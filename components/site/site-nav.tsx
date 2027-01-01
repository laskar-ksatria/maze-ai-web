"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Bot } from "@/components/kit/bot";
import { track } from "@/lib/analytics";
import { ORDER, ROBOTS, projectAt, wipeBetween, type Project } from "@/lib/site/robots";

/** `look` = latar dan tema tiap tab: malam, jam tidur, kertas surat, dan langit siang. */
const TAB: Record<Project, { look: string; active: string }> = {
  maze: { look: "border-wall border-r-0 bg-night", active: "text-amber" },
  alcyone: { look: "bedtime border-r-0 bg-navy", active: "text-brim" },
  mail: { look: "day mail bg-letter", active: "text-seal" },
  farm: { look: "day border-l-0 bg-ice", active: "text-bark" },
};

/** true selama pengunjung menggulir turun dan sudah jauh dari atas halaman. */
function useScrolledAway() {
  const [away, setAway] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    last.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const d = y - last.current;
      if (y < 96) {
        last.current = y;
        setAway(false);
        return;
      }
      // abaikan getaran kecil; geser titik acuan hanya saat arahnya jelas
      if (Math.abs(d) < 10) return;
      last.current = y;
      setAway(d > 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return [away, setAway] as const;
}

/**
 * Navigasi halaman robot: kembali ke layar pilih, atau pindah langsung ke robot lain. Urutan tabnya sama
 * dengan barisannya di landing, dan garis dithernya menyapu ke arah tab yang dipilih.
 * Bersembunyi saat menggulir turun supaya demonya dapat satu layar penuh.
 */
export function SiteNav() {
  const here = projectAt(usePathname()) ?? "maze";
  const [away, setAway] = useScrolledAway();

  // halaman baru selalu mulai dari atas, dengan navigasi terlihat
  const [page, setPage] = useState(here);
  if (page !== here) {
    setPage(here);
    setAway(false);
  }

  useEffect(() => {
    const timer = setTimeout(() => track("project_view", { project: here }), 1500);
    return () => clearTimeout(timer);
  }, [here]);

  return (
    <nav
      aria-label="Robots"
      inert={away}
      style={{ viewTransitionName: "site-nav" }}
      className={cn(
        // selebar layar, tapi hanya kotak-kotaknya yang menerima klik
        "pointer-events-none fixed inset-x-0 top-0 z-40 transition-[translate] duration-300 ease-out-expo motion-reduce:transition-none",
        away && "-translate-y-[calc(100%+0.5rem)]",
      )}
    >
      <div className="mx-auto flex max-w-site items-stretch justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6 lg:px-8">
        <Link
          href="/"
          transitionTypes={["home"]}
          aria-label="All models"
          className="group/home pointer-events-auto flex min-h-12 min-w-12 items-center justify-center gap-3 border-2 border-wall bg-night px-2.5 font-pixel text-sm text-sand shadow-px shadow-ink/70 transition-colors hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky active:text-butter sm:px-3.5"
        >
          {/* keempat jam dalam ukuran kecil: tengah malam, jam tidur, senja, siang. Terangkat sedikit saat disorot. */}
          <span aria-hidden className="flex h-5 w-7 border-2 border-sand transition-transform duration-150 ease-out group-hover/home:-translate-y-0.5 group-active/home:translate-y-0.5 motion-reduce:transition-none">
            <i className="flex-1 bg-panel-2" />
            <i className="flex-1 bg-bonnet" />
            <i className="flex-1 bg-ember" />
            <i className="flex-1 bg-azure" />
          </span>
          <span className="max-sm:hidden">All models</span>
        </Link>

        <div className="pointer-events-auto flex grow shadow-px shadow-ink/70 sm:max-w-xl">
          {ORDER.map((project) => {
            const on = project === here;
            const { look, active } = TAB[project];
            return (
              <Link
                key={project}
                href={ROBOTS[project].href}
                transitionTypes={[wipeBetween(here, project)]}
                onNavigate={() => track("project_select", { project, source: "dock" })}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "group/tab flex min-h-12 min-w-11 flex-1 items-center justify-center gap-2 border-2 px-1.5 font-pixel text-sm focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky sm:gap-2.5 sm:px-3",
                  look,
                  on ? cn(active, "max-sm:flex-[2_0_auto]") : "text-muted-foreground hover:text-foreground active:text-foreground",
                )}
              >
                <span className={cn("transition-transform duration-150 ease-out group-hover/tab:-translate-y-0.5 group-active/tab:translate-y-0.5 motion-reduce:transition-none", on && "max-[22.5rem]:hidden")}>
                  <Bot name={project} pose={on ? "idle" : "sleep"} className="[--u:2px]" />
                </span>
                {/* HP: hanya tab yang aktif bernama, yang lain cukup robotnya */}
                <span className={cn(!on && "max-sm:sr-only")}>{ROBOTS[project].word}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
