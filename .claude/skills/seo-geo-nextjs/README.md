# SEO & GEO Playbook for Next.js

An agent skill that scaffolds production-grade SEO and GEO (Generative Engine Optimization) for Next.js applications.

**SEO** gets you found by search engines. **GEO** gets you cited by AI assistants.

## What it does

When triggered, this skill walks through a 10-step playbook:

1. **Structured Data** — JSON-LD schemas (Organization, WebSite, SoftwareApplication, BlogPosting, BreadcrumbList, WebPage, FAQPage)
2. **Metadata Strategy** — Root layout defaults, per-page metadata, dynamic `generateMetadata()` for blog posts
3. **Sitemap & Robots** — `next-sitemap` configuration with auto-generated sitemap.xml and robots.txt
4. **GEO / llms.txt** — Plain-text file that helps AI assistants understand and cite your product
5. **Locale & Language** — `lang` attributes, OpenGraph locale, JSON-LD `inLanguage`
6. **Semantic HTML** — Landmark elements, heading hierarchy, ARIA attributes
7. **Dynamic OG Image** — `opengraph-image.tsx` with Edge runtime
8. **Performance & Monitoring** — Vercel Analytics, font optimization, static generation
9. **Security Headers** — X-Frame-Options, Content-Type-Options, Referrer-Policy, Permissions-Policy
10. **Blog-Specific SEO** — Canonical URLs, breadcrumbs, article-type OpenGraph, BlogPosting schema

Works for both new projects and existing codebases (audit mode).

## Install

```bash
# Claude Code / skills.sh
npx skills add stevewerme/seo-geo-nextjs

# Or manually
# Copy the seo-geo-nextjs/ directory to ~/.claude/skills/
```

For Claude.ai, upload the `.skill` file in **Settings > Skills**.

## Usage

Just ask your agent:

- "Add SEO and GEO to this Next.js project"
- "Audit this site's SEO setup"
- "Create an llms.txt for this product"
- "Add structured data to my Next.js app"

The skill triggers automatically based on context.

### Audit mode

The skill bundles an audit script at `scripts/audit.py` that scans a Next.js project and reports what's present, partial, or missing across all 10 playbook areas:

```bash
python scripts/audit.py /path/to/your/project
```

Outputs a terminal report + `seo-audit-results.json` for programmatic use.

## Structure

```
seo-geo-nextjs/
├── SKILL.md                          # Main playbook (entry point)
├── references/
│   └── implementation-guide.md       # Code patterns, templates, examples
├── scripts/
│   └── audit.py                      # Automated SEO/GEO audit scanner
├── evals/
│   └── evals.json                    # Test cases for skill validation
├── LICENSE                           # MIT
└── README.md
```

## License

MIT
