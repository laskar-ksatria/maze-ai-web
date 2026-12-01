#!/usr/bin/env python3
"""
SEO & GEO Audit Script for Next.js Projects

Scans a Next.js project directory and reports what's present, partial, or missing
across the 10 areas of the SEO/GEO playbook.

Usage:
    python audit.py /path/to/nextjs/project
    python audit.py .
"""

import json
import os
import re
import sys
from pathlib import Path


class AuditResult:
    PASS = "✅"
    PARTIAL = "⚠️"
    FAIL = "❌"
    SKIP = "⏭️"

    def __init__(self):
        self.results = []

    def add(self, category: str, check: str, status: str, detail: str = "", impact: str = ""):
        self.results.append({
            "category": category,
            "check": check,
            "status": status,
            "detail": detail,
            "impact": impact,
        })

    def summary(self):
        total = len([r for r in self.results if r["status"] != self.SKIP])
        passed = len([r for r in self.results if r["status"] == self.PASS])
        partial = len([r for r in self.results if r["status"] == self.PARTIAL])
        failed = len([r for r in self.results if r["status"] == self.FAIL])
        return total, passed, partial, failed

    def print_report(self):
        print("\n" + "=" * 60)
        print("SEO & GEO AUDIT REPORT")
        print("=" * 60)

        current_cat = None
        for r in self.results:
            if r["category"] != current_cat:
                current_cat = r["category"]
                print(f"\n--- {current_cat} ---")
            line = f"  {r['status']} {r['check']}"
            if r["detail"]:
                line += f"  ({r['detail']})"
            if r["impact"]:
                line += f"  [{r['impact']}]"
            print(line)

        total, passed, partial, failed = self.summary()
        print(f"\n{'=' * 60}")
        print(f"SCORE: {passed}/{total} passed, {partial} partial, {failed} missing")

        if failed > 0:
            print(f"\nTop priorities to fix:")
            priority_order = ["High", "Medium", "Low"]
            for priority in priority_order:
                fails_at_priority = [
                    r for r in self.results
                    if r["status"] == self.FAIL and r["impact"] == priority
                ]
                for r in fails_at_priority:
                    print(f"  → {r['check']} [{r['impact']}]")

        print()


def find_files(root: Path, pattern: str) -> list[Path]:
    """Recursively find files matching a glob pattern, ignoring node_modules and .next."""
    results = []
    for path in root.rglob(pattern):
        parts = path.parts
        if "node_modules" in parts or ".next" in parts:
            continue
        results.append(path)
    return results


def read_file(path: Path) -> str:
    """Read file contents, return empty string on failure."""
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""


def file_contains(path: Path, pattern: str) -> bool:
    """Check if a file contains a regex pattern."""
    content = read_file(path)
    return bool(re.search(pattern, content))


def any_file_contains(files: list[Path], pattern: str) -> bool:
    """Check if any file in list contains a regex pattern."""
    return any(file_contains(f, pattern) for f in files)


def audit_project(project_root: Path) -> AuditResult:
    result = AuditResult()

    # Resolve paths
    public_dir = project_root / "public"
    app_dir = project_root / "app"
    src_app_dir = project_root / "src" / "app"

    # Detect app directory (app/ or src/app/)
    if src_app_dir.exists():
        app = src_app_dir
    elif app_dir.exists():
        app = app_dir
    else:
        app = None

    pkg_json_path = project_root / "package.json"
    pkg_json = {}
    if pkg_json_path.exists():
        try:
            pkg_json = json.loads(read_file(pkg_json_path))
        except json.JSONDecodeError:
            pass

    next_config_candidates = [
        project_root / "next.config.ts",
        project_root / "next.config.js",
        project_root / "next.config.mjs",
    ]
    next_config = None
    for c in next_config_candidates:
        if c.exists():
            next_config = c
            break

    all_tsx = find_files(project_root, "*.tsx")
    all_ts = find_files(project_root, "*.ts")
    all_code = all_tsx + all_ts

    # ========================================
    # 1. GEO — llms.txt
    # ========================================
    llms_txt = public_dir / "llms.txt"
    if llms_txt.exists():
        content = read_file(llms_txt)
        line_count = len(content.strip().splitlines())
        if line_count >= 10:
            result.add("GEO", "llms.txt exists and has content", AuditResult.PASS,
                        f"{line_count} lines", "High")
        else:
            result.add("GEO", "llms.txt exists but very short", AuditResult.PARTIAL,
                        f"only {line_count} lines", "High")
    else:
        result.add("GEO", "llms.txt exists", AuditResult.FAIL, "not found in /public", "High")

    # ========================================
    # 2. Structured Data (JSON-LD)
    # ========================================
    jsonld_files = [f for f in all_code if file_contains(f, r'application/ld\+json')]
    schema_module = [f for f in all_code if file_contains(f, r'@context.*schema\.org')]

    if jsonld_files:
        result.add("Schema", "JSON-LD rendered in pages", AuditResult.PASS,
                    f"found in {len(jsonld_files)} file(s)", "High")
    elif schema_module:
        result.add("Schema", "JSON-LD schema module exists", AuditResult.PARTIAL,
                    "schemas defined but not rendered via <script>", "High")
    else:
        result.add("Schema", "JSON-LD structured data", AuditResult.FAIL,
                    "no schema.org references found", "High")

    # Check for specific schema types
    schema_types = {
        "Organization": (r'"@type":\s*"Organization"', "High"),
        "WebSite": (r'"@type":\s*"WebSite"', "Medium"),
        "BreadcrumbList": (r'"@type":\s*"BreadcrumbList"', "Medium"),
        "BlogPosting": (r'"@type":\s*"BlogPosting"', "Medium"),
        "SoftwareApplication": (r'"@type":\s*"SoftwareApplication"', "Low"),
        "FAQPage": (r'"@type":\s*"FAQPage"', "Low"),
    }
    # Also check for unquoted patterns (template literals, function returns)
    for schema_name, (pattern, impact) in schema_types.items():
        alt_pattern = f"@type.*{schema_name}"
        if any_file_contains(all_code, pattern) or any_file_contains(all_code, alt_pattern):
            result.add("Schema", f"{schema_name} schema", AuditResult.PASS, "", impact)
        else:
            result.add("Schema", f"{schema_name} schema", AuditResult.FAIL, "not found", impact)

    # ========================================
    # 3. Metadata
    # ========================================
    if app:
        layout_candidates = [app / "layout.tsx", app / "layout.ts", app / "layout.jsx"]
        layout_file = next((f for f in layout_candidates if f.exists()), None)

        if layout_file:
            layout_content = read_file(layout_file)

            if "metadataBase" in layout_content:
                result.add("Meta", "metadataBase in root layout", AuditResult.PASS, "", "High")
            else:
                result.add("Meta", "metadataBase in root layout", AuditResult.FAIL, "", "High")

            if "template:" in layout_content or "template'" in layout_content:
                result.add("Meta", "Title template configured", AuditResult.PASS, "", "Medium")
            else:
                result.add("Meta", "Title template configured", AuditResult.FAIL, "", "Medium")

            if "openGraph" in layout_content:
                result.add("Meta", "OpenGraph defaults in root layout", AuditResult.PASS, "", "High")
            else:
                result.add("Meta", "OpenGraph defaults in root layout", AuditResult.FAIL, "", "High")

            if "twitter" in layout_content:
                result.add("Meta", "Twitter card config", AuditResult.PASS, "", "Medium")
            else:
                result.add("Meta", "Twitter card config", AuditResult.FAIL, "", "Medium")
        else:
            result.add("Meta", "Root layout file", AuditResult.FAIL, "no layout.tsx found in app/", "High")

        # Check for generateMetadata in dynamic routes
        gen_meta_files = [f for f in all_code if file_contains(f, r'generateMetadata')]
        if gen_meta_files:
            result.add("Meta", "Dynamic generateMetadata()", AuditResult.PASS,
                        f"found in {len(gen_meta_files)} file(s)", "Medium")
        else:
            result.add("Meta", "Dynamic generateMetadata()", AuditResult.PARTIAL,
                        "no dynamic metadata found (may not be needed)", "Medium")

        # Check canonical URLs
        if any_file_contains(all_code, r'canonical'):
            result.add("Meta", "Canonical URLs", AuditResult.PASS, "", "High")
        else:
            result.add("Meta", "Canonical URLs", AuditResult.FAIL, "", "High")
    else:
        result.add("Meta", "App directory", AuditResult.FAIL,
                    "no app/ or src/app/ found", "High")

    # ========================================
    # 4. Sitemap & Robots
    # ========================================
    sitemap_config = project_root / "next-sitemap.config.js"
    sitemap_config_mjs = project_root / "next-sitemap.config.mjs"
    has_sitemap_config = sitemap_config.exists() or sitemap_config_mjs.exists()

    # Also check for Next.js built-in sitemap (app/sitemap.ts)
    has_builtin_sitemap = False
    if app:
        for ext in [".ts", ".tsx", ".js", ".jsx"]:
            if (app / f"sitemap{ext}").exists():
                has_builtin_sitemap = True
                break

    deps = {**pkg_json.get("dependencies", {}), **pkg_json.get("devDependencies", {})}
    has_sitemap_dep = "next-sitemap" in deps

    if has_builtin_sitemap:
        result.add("Sitemap", "Sitemap configuration", AuditResult.PASS,
                    "using Next.js built-in app/sitemap.ts", "High")
    elif has_sitemap_config and has_sitemap_dep:
        result.add("Sitemap", "Sitemap configuration", AuditResult.PASS,
                    "next-sitemap configured", "High")
    elif has_sitemap_dep:
        result.add("Sitemap", "Sitemap configuration", AuditResult.PARTIAL,
                    "next-sitemap in deps but no config file", "High")
    else:
        result.add("Sitemap", "Sitemap configuration", AuditResult.FAIL,
                    "no sitemap setup found", "High")

    # Check postbuild script
    scripts = pkg_json.get("scripts", {})
    if "postbuild" in scripts and "sitemap" in scripts.get("postbuild", ""):
        result.add("Sitemap", "Postbuild sitemap generation", AuditResult.PASS, "", "Medium")
    elif has_builtin_sitemap:
        result.add("Sitemap", "Postbuild sitemap generation", AuditResult.SKIP,
                    "not needed with built-in sitemap", "")
    else:
        result.add("Sitemap", "Postbuild sitemap generation", AuditResult.FAIL, "", "Medium")

    # Check robots.txt
    robots_txt = public_dir / "robots.txt"
    has_builtin_robots = False
    if app:
        for ext in [".ts", ".tsx", ".js"]:
            if (app / f"robots{ext}").exists():
                has_builtin_robots = True
                break

    if robots_txt.exists() or has_builtin_robots:
        result.add("Sitemap", "robots.txt", AuditResult.PASS, "", "High")
    elif has_sitemap_config and "generateRobotsTxt" in read_file(
        sitemap_config if sitemap_config.exists() else sitemap_config_mjs
    ):
        result.add("Sitemap", "robots.txt", AuditResult.PASS,
                    "auto-generated by next-sitemap", "High")
    else:
        result.add("Sitemap", "robots.txt", AuditResult.FAIL, "", "High")

    # ========================================
    # 5. HTML & Language
    # ========================================
    if app:
        layout_candidates = [app / "layout.tsx", app / "layout.ts", app / "layout.jsx"]
        layout_file = next((f for f in layout_candidates if f.exists()), None)
        if layout_file:
            content = read_file(layout_file)
            if re.search(r'<html\s+[^>]*lang=', content):
                result.add("HTML", "<html lang> attribute", AuditResult.PASS, "", "High")
            else:
                result.add("HTML", "<html lang> attribute", AuditResult.FAIL, "", "High")
        else:
            result.add("HTML", "<html lang> attribute", AuditResult.FAIL,
                        "no root layout found", "High")

    # Semantic landmarks (spot check across all tsx files)
    has_main = any_file_contains(all_tsx, r'<main[\s>]')
    has_header = any_file_contains(all_tsx, r'<header[\s>]')
    has_footer = any_file_contains(all_tsx, r'<footer[\s>]')
    has_nav = any_file_contains(all_tsx, r'<nav[\s>]')

    landmark_count = sum([has_main, has_header, has_footer, has_nav])
    if landmark_count >= 3:
        result.add("HTML", "Semantic landmarks", AuditResult.PASS,
                    f"found {landmark_count}/4 (main, header, footer, nav)", "Medium")
    elif landmark_count >= 1:
        result.add("HTML", "Semantic landmarks", AuditResult.PARTIAL,
                    f"found {landmark_count}/4", "Medium")
    else:
        result.add("HTML", "Semantic landmarks", AuditResult.FAIL,
                    "no semantic landmarks found", "Medium")

    # ========================================
    # 6. OG Image
    # ========================================
    if app:
        og_patterns = ["opengraph-image.tsx", "opengraph-image.ts",
                       "opengraph-image.jsx", "opengraph-image.js",
                       "opengraph-image.png", "opengraph-image.jpg"]
        has_og_image = any((app / p).exists() for p in og_patterns)
        if has_og_image:
            result.add("OG", "Dynamic/static OG image", AuditResult.PASS, "", "Medium")
        else:
            result.add("OG", "Dynamic/static OG image", AuditResult.FAIL,
                        "no opengraph-image file in app/", "Medium")

    # ========================================
    # 7. Security Headers
    # ========================================
    if next_config:
        config_content = read_file(next_config)
        headers_found = []
        for header in ["X-Frame-Options", "X-Content-Type-Options",
                       "Referrer-Policy", "Permissions-Policy"]:
            if header in config_content:
                headers_found.append(header)

        if len(headers_found) >= 3:
            result.add("Security", "Security headers", AuditResult.PASS,
                        f"{len(headers_found)}/4 headers configured", "Low")
        elif headers_found:
            result.add("Security", "Security headers", AuditResult.PARTIAL,
                        f"only {len(headers_found)}/4: {', '.join(headers_found)}", "Low")
        else:
            result.add("Security", "Security headers", AuditResult.FAIL,
                        "no security headers in next.config", "Low")
    else:
        result.add("Security", "Security headers", AuditResult.FAIL,
                    "no next.config file found", "Low")

    # ========================================
    # 8. Performance
    # ========================================
    if "@vercel/analytics" in deps:
        result.add("Perf", "Vercel Analytics", AuditResult.PASS, "", "Medium")
    else:
        result.add("Perf", "Vercel Analytics", AuditResult.FAIL,
                    "not in dependencies (skip if not on Vercel)", "Medium")

    if any_file_contains(all_code, r'next/image'):
        result.add("Perf", "next/image usage", AuditResult.PASS, "", "Medium")
    else:
        result.add("Perf", "next/image usage", AuditResult.FAIL, "", "Medium")

    if any_file_contains(all_code, r'generateStaticParams'):
        result.add("Perf", "Static generation (generateStaticParams)", AuditResult.PASS, "", "Medium")
    else:
        result.add("Perf", "Static generation (generateStaticParams)", AuditResult.PARTIAL,
                    "not found (may not be needed)", "Medium")

    # ========================================
    # 9. i18n consistency
    # ========================================
    if any_file_contains(all_code, r"inLanguage"):
        result.add("i18n", "JSON-LD inLanguage", AuditResult.PASS, "", "Medium")
    else:
        result.add("i18n", "JSON-LD inLanguage", AuditResult.FAIL, "", "Medium")

    og_locale = any_file_contains(all_code, r"locale:")
    if og_locale:
        result.add("i18n", "OG locale", AuditResult.PASS, "", "Medium")
    else:
        result.add("i18n", "OG locale", AuditResult.FAIL, "", "Medium")

    return result


def main():
    if len(sys.argv) < 2:
        print("Usage: python audit.py <path-to-nextjs-project>")
        print("Example: python audit.py .")
        sys.exit(1)

    project_root = Path(sys.argv[1]).resolve()

    if not project_root.exists():
        print(f"Error: {project_root} does not exist")
        sys.exit(1)

    pkg_json = project_root / "package.json"
    if not pkg_json.exists():
        print(f"Error: No package.json found in {project_root}")
        print("Are you sure this is a Next.js project?")
        sys.exit(1)

    print(f"Auditing: {project_root}")
    result = audit_project(project_root)
    result.print_report()

    # Also write JSON output for programmatic use
    json_output = project_root / "seo-audit-results.json"
    with open(json_output, "w") as f:
        json.dump({
            "project": str(project_root),
            "results": result.results,
            "summary": {
                "total": result.summary()[0],
                "passed": result.summary()[1],
                "partial": result.summary()[2],
                "failed": result.summary()[3],
            },
        }, f, indent=2)
    print(f"JSON results saved to: {json_output}")


if __name__ == "__main__":
    main()
