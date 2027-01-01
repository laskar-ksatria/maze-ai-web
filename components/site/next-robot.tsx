"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Robot } from "@/components/kit/robot";
import { Traveller } from "@/components/site/page-wipe";
import { SKY, SOLO } from "@/components/site/world-look";
import { PixelPlate } from "@/components/ui/pixel-button";
import { track } from "@/lib/analytics";
import { useReducedMotion } from "@/lib/hooks";
import { onTick } from "@/lib/kit/ticker";
import type { Box, View } from "@/lib/scene/world";
import { ROBOTS, nextRobot, type Project } from "@/lib/site/robots";
import { cn } from "@/lib/utils";

/** Dunia satu robot selebar induknya; tepi atasnya larut ke halaman di atasnya. */
function WorldStrip({ project }: { project: Project }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const box = frame.current;
    const band = box?.parentElement;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!box || !band || !cv || !ctx) return;
    let dead = false;
    let unsub: (() => void) | null = null;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let pointer: { x: number; y: number } | null = null;
    let s = 2;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const b = box.getBoundingClientRect();
      pointer = { x: (e.clientX - b.left) / s, y: (e.clientY - b.top) / s };
    };
    const leave = () => (pointer = null);
    band.addEventListener("pointermove", move);
    band.addEventListener("pointerleave", leave);

    let io: IntersectionObserver | undefined;
    let ro: ResizeObserver | undefined;
    (async () => {
      const { Stage, makeWorld } = await import("@/lib/scene/worlds");
      const world = await makeWorld(project);
      if (dead) return;
      const stage = new Stage(ctx);
      let view: View;
      const draw = (dt: number, clock: number) => stage.draw(world, view, dt, { clock, pointer });
      const layout = () => {
        s = parseFloat(getComputedStyle(box).getPropertyValue("--s")) || 2;
        const w = Math.ceil(box.clientWidth / s);
        const h = Math.ceil(box.clientHeight / s);
        const bot = band.querySelector("[data-door]")!.getBoundingClientRect();
        const cols = window.matchMedia("(min-width: 36rem) and (orientation: landscape)").matches;
        cv.width = w;
        cv.height = h;
        cv.style.width = `${w * s}px`;
        cv.style.height = `${h * s}px`;
        world.layout(w, h);
        const gy = Math.round((bot.bottom - box.getBoundingClientRect().top) / s) - 3;
        const copy = band.querySelector("[data-copy]")!.getBoundingClientRect();
        const origin = box.getBoundingClientRect();
        const calm = [copy.left - origin.left, copy.top - origin.top, copy.right - origin.left, copy.bottom - origin.top].map((v, i) => v / s + (i < 2 ? -3 : 3)) as Box;
        view = { box: [0, 0, w, h], fx: Math.round(w * (cols ? SOLO[project].at : 0.5)), gy, calm };
        draw(0, 2400);
      };
      layout();
      ro = new ResizeObserver(() => {
        if (Math.ceil(box.clientWidth / s) === cv.width && Math.ceil(box.clientHeight / s) === cv.height) return;
        clearTimeout(pending);
        pending = setTimeout(layout, 120);
      });
      ro.observe(box);
      if (reduce) return;
      io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) unsub ??= onTick(draw);
        else {
          unsub?.();
          unsub = null;
        }
      });
      io.observe(box);
    })().catch(() => {
      // aset gagal dimuat: warna langitnya saja, link-nya tetap bekerja
    });

    return () => {
      dead = true;
      clearTimeout(pending);
      io?.disconnect();
      ro?.disconnect();
      unsub?.();
      band.removeEventListener("pointermove", move);
      band.removeEventListener("pointerleave", leave);
    };
  }, [project, reduce]);

  return (
    <div ref={frame} aria-hidden className="pointer-events-none absolute inset-x-0 top-[calc(-20*var(--s))] bottom-0 -z-10 overflow-hidden">
      <canvas ref={canvas} className="pixelated block" />
    </div>
  );
}

/** Akhir halaman robot: dunia robot berikutnya, seluruhnya satu link. Robotnya berjalan ke judul halamannya. */
export function NextRobot({ after }: { after: Project }) {
  const next = nextRobot(after);
  const { href, word, line, name, enter } = ROBOTS[next];
  const look = SKY[next];
  const [hot, setHot] = useState(false);
  return (
    <section data-bar-end aria-label="Next robot" className="stage-scale relative isolate z-10">
      <div aria-hidden className={cn("absolute inset-0 -z-20", look.fill)} />
      <WorldStrip project={next} />
      <Link
        href={href}
        transitionTypes={["dive"]}
        onNavigate={() => track("project_select", { project: next, source: "next" })}
        onPointerEnter={() => setHot(true)}
        onPointerLeave={() => setHot(false)}
        onPointerDown={() => setHot(true)}
        onPointerCancel={() => setHot(false)}
        className={cn("group/pane relative block h-[88svh] min-h-[34rem] outline-none cols:min-h-[22rem]", look.text)}
      >
        <span className="sr-only">{`Next: ${name}. ${line} ${enter}.`}</span>
        <span aria-hidden className="mx-auto flex size-full max-w-site flex-col px-4 pt-[7svh] sm:px-6 lg:px-8">
          <span data-copy className={cn("flex flex-col items-start gap-3 cols:w-[min(30rem,42%)]", SOLO[next].side)}>
            <span className="font-pixel text-base sm:text-lg">Next robot</span>
            <span className={cn("font-pixel text-(length:--word) leading-[0.85] uppercase [text-shadow:0.0625em_0.0625em_0_var(--drop)]", look.word)}>{word}</span>
            <span className="max-w-[26ch] text-base leading-snug cols:[@media(max-height:30rem)]:hidden xl:text-lg">{line}</span>
            <PixelPlate size="lg" className="mt-1" faceClassName={cn("group-active/pane:translate-1", hot && "-translate-0.5")}>
              {enter}
            </PixelPlate>
          </span>
        </span>
        <span aria-hidden className={cn("absolute bottom-[calc(20*var(--s))] left-1/2 -translate-x-1/2 cols:bottom-[calc(var(--ground)-12*var(--s))]", SOLO[next].place)}>
          <Traveller robot={next}>
            <span data-door className="block">
              <span className={cn("block", hot && "motion-safe:animate-bot-hop")}>
                <Robot project={next} hot={hot} />
              </span>
            </span>
          </Traveller>
        </span>
        <span aria-hidden className="absolute inset-3 hidden border-4 border-current group-focus-visible/pane:block" />
      </Link>
    </section>
  );
}
