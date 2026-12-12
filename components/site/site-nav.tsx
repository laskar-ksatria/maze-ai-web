"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { Bot } from "@/components/kit/bot";
import { useSection } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import { SECTION, travel, type Project } from "@/lib/site/journey";

const TABS: { project: Project; name: string; active: string }[] = [
  { project: "maze", name: "Maze AI", active: "text-amber" },
  { project: "farm", name: "Farm AI", active: "text-bark" },
];

/** Warna bar browser mobile mengikuti section: malam atau langit siang. */
const CHROME = { night: "#0d0f14", day: "#f4ecd8" };

/** true setelah pengunjung menggulir ke atas, false lagi begitu menggulir ke bawah. */
function useScrollingUp() {
  const [up, setUp] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    last.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - last.current;
      // abaikan getaran kecil; geser titik acuan hanya saat arahnya jelas
      if (Math.abs(d) < 10) return;
      last.current = y;
      setUp(d < 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return up;
}

/**
 * Pemindah proyek: versi mini hero, separuh malam separuh siang. Tersembunyi di hero (hero-nya
 * sendiri adalah navigasi) dan saat menggulir turun, supaya demo dapat satu layar penuh.
 */
export function SiteNav() {
  const section = useSection();
  const up = useScrollingUp();
  const shown = up && section !== "hero";

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", section === "farm" ? CHROME.day : CHROME.night);
  }, [section]);

  const seen = useRef(new Set<Project>());
  useEffect(() => {
    if ((section !== "maze" && section !== "farm") || seen.current.has(section)) return;
    // hitung hanya bila benar-benar berhenti di sana, bukan terlewati saat menuju section lain
    const timer = setTimeout(() => {
      seen.current.add(section);
      track("project_view", { project: section });
    }, 1500);
    return () => clearTimeout(timer);
  }, [section]);

  const go = (e: MouseEvent, project: Project) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    track("project_select", { project, source: "dock" });
    travel(project);
  };

  return (
    <nav
      aria-label="Switch project"
      inert={!shown}
      className={cn(
        // nav selebar layar, tapi hanya kotak tab yang menerima klik: sisanya tembus ke tombol di bawahnya
        "pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] transition-[translate,opacity] duration-300 ease-out-expo motion-reduce:transition-none",
        !shown && "-translate-y-full opacity-0",
      )}
    >
      <div className={cn("grid w-full max-w-sm grid-cols-2 shadow-px shadow-ink/70", shown && "pointer-events-auto")}>
        {TABS.map(({ project, name, active }) => {
          const on = section === project;
          return (
            <a
              key={project}
              href={`#${SECTION[project]}`}
              onClick={(e) => go(e, project)}
              aria-current={on ? "true" : undefined}
              className={cn(
                "group/tab flex min-h-12 items-center justify-center gap-2.5 border-2 px-3 font-pixel text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky",
                project === "maze" ? "border-wall border-r-0 bg-night" : "day border-l-0 bg-ice",
                on ? active : "text-muted-foreground hover:text-foreground active:text-foreground",
              )}
            >
              <span className="transition-transform duration-150 ease-out group-hover/tab:-translate-y-0.5 group-active/tab:translate-y-0.5 motion-reduce:transition-none">
                <Bot name={project} pose={on ? "idle" : "sleep"} className="[--u:2px]" />
              </span>
              {name}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
