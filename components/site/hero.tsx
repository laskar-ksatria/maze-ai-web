import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { PixelPlate } from "@/components/ui/pixel-button";
import { HeroStage } from "@/components/site/hero-stage";
import { SceneBot, type SceneLight } from "@/components/site/scene-bot";
import type { Project } from "@/lib/site/journey";

const HEADLINE = ["Two robots.", "One works nights."];

const PROJECTS: { project: Project; shift: string; name: string; text: string; cta: string }[] = [
  {
    project: "maze",
    shift: "Night shift",
    name: "Maze AI",
    text: "Finds its way out of a maze it can't see.",
    cta: "Enter the maze",
  },
  {
    project: "farm",
    shift: "Day shift",
    name: "Farm AI",
    text: "Runs a whole farm on its own, then sleeps at night.",
    cta: "Visit the farm",
  },
];

const TITLE_COLOR: Record<SceneLight, Record<Project, string>> = {
  night: { maze: "text-amber [--drop:var(--color-rust)]", farm: "text-lime [--drop:var(--color-teal)]" },
  day: { maze: "text-bark [--drop:var(--color-amber)]", farm: "text-bark [--drop:var(--color-straw)]" },
};

/** Tombol di bawah tiap robot: posisi terhadap garis tengah, dan terangkat/tertekan bersama separuhnya. */
const BUTTON: Record<Project, { side: string; lift: string }> = {
  maze: {
    side: "justify-end pr-1.5 pl-4 sm:pr-[calc(6*var(--s))]",
    lift: "group-data-[hot=maze]/hero:-translate-0.5 group-data-[press=maze]/hero:translate-1",
  },
  farm: {
    side: "justify-start pr-5 pl-1.5 sm:pl-[calc(6*var(--s))]",
    lift: "group-data-[hot=farm]/hero:-translate-0.5 group-data-[press=farm]/hero:translate-1",
  },
};

/** Satu lapisan isi hero. Dirender dua kali dengan tata letak identik, hanya cahayanya berbeda. */
function HeroFace({ light }: { light: SceneLight }) {
  return (
    <>
      <div
        data-copy
        className="px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] text-center motion-safe:animate-rise sm:pt-9"
      >
        <p className="font-pixel text-[clamp(1.375rem,2.6vw,2.5rem)] leading-[1.15]">
          {HEADLINE.map((line) => (
            <span key={line} className="block sm:inline">
              {line}{" "}
            </span>
          ))}
        </p>
        <p className="mt-2 text-base text-muted-foreground sm:text-lg">Pick a robot and watch it work.</p>
      </div>

      <div className="mx-auto grid max-w-[110rem] grid-cols-2 gap-x-3 px-4 min-[23rem]:gap-x-7 sm:gap-x-16 pt-6 sm:px-6 lg:px-8 lg:pt-[calc(6*var(--s))]">
        {PROJECTS.map((p) => (
          <div
            key={p.project}
            data-blurb={p.project}
            className={cn("flex min-w-0 flex-col gap-2 lg:gap-3", p.project === "farm" ? "lg:justify-self-end" : "lg:justify-self-start")}
          >
            <p className="font-pixel text-xs text-muted-foreground sm:text-sm">{p.shift}</p>
            <p
              className={cn(
                "font-pixel text-[calc(8*var(--u))] leading-[0.9] [text-shadow:0.0625em_0.0625em_0_var(--drop)] max-[22.5rem]:text-[2.5rem]",
                TITLE_COLOR[light][p.project],
              )}
            >
              {p.name.split(" ").map((word, i) => (
                <Fragment key={word}>
                  {i > 0 && " "}
                  <span className="inline-block whitespace-nowrap">
                    {[...word].map((ch, j) => (
                      <span
                        key={j}
                        className="inline-block motion-safe:animate-drop"
                        style={{ animationDelay: `${60 + (i * 4 + j) * 45}ms` }}
                      >
                        {ch}
                      </span>
                    ))}
                  </span>
                </Fragment>
              ))}
            </p>
            <p className="max-w-[26ch] text-base leading-normal text-pretty motion-safe:animate-rise motion-safe:[animation-delay:420ms] lg:text-lg">
              {p.text}
            </p>
          </div>
        ))}
      </div>

      <SceneBot name="maze" light={light} />
      <SceneBot name="farm" light={light} />

      <div data-ground className="absolute inset-x-0 bottom-0 grid h-(--ground) grid-cols-2 pt-[calc(13*var(--s))]">
        {PROJECTS.map((p) => (
          <div key={p.project} className={cn("flex min-w-0 items-start", BUTTON[p.project].side)}>
            <PixelPlate
              data-cover
              size="lg"
              className="w-full motion-safe:animate-rise motion-safe:[animation-delay:560ms] sm:w-auto"
              faceClassName={cn("px-2 text-sm whitespace-nowrap sm:px-6 sm:text-base", BUTTON[p.project].lift)}
            >
              {p.cta}
            </PixelPlate>
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Pembuka halaman sekaligus pemilih proyek: dua robot di dunia yang sama, satu bekerja malam dan
 * satu siang. Klik separuh kiri atau kanan menggulir halus ke section-nya.
 */
export function Hero() {
  return <HeroStage title={HEADLINE.join(" ")} night={<HeroFace light="night" />} day={<HeroFace light="day" />} />;
}
