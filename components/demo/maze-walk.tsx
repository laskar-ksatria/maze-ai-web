"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useKit, useReducedMotion, useScrub } from "@/lib/hooks";
import { PLANS, planWalk, tally, type PlanName } from "@/lib/maze/walk";
import { drawWalk, walkFrame } from "@/lib/maze/walk-draw";

const WIDE = "(min-width: 40rem)";
function subscribeWide(fn: () => void) {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Robot baru berangkat setelah panggungnya menempel, dan berdiri sebentar di pintu keluar sebelum lewat. */
const START = 0.02;
const END = 0.97;

/**
 * Panggung yang digerakkan gulir: posisi gulir = posisi robot di labirin contoh. Menggulir balik
 * membatalkan langkahnya. Keterangannya berganti tepat saat kejadiannya; semuanya selalu ada di DOM, jadi
 * tetap terbaca screen reader. Reduced motion: tanpa sticky, langsung keadaan akhir dan semua keterangan.
 */
export function MazeWalk({ intro, captions, note }: { intro: ReactNode; captions: { title: string; text: string }[]; note: string }) {
  const track = useRef<HTMLDivElement>(null);
  const figure = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const at = useRef(0);
  const [active, setActive] = useState(0);
  const { kit } = useKit();
  const reduce = useReducedMotion();
  const plan: PlanName = useSyncExternalStore(
    subscribeWide,
    () => (window.matchMedia(WIDE).matches ? "wide" : "tall"),
    () => "tall",
  );
  const walk = useMemo(() => planWalk(PLANS[plan]), [plan]);

  useScrub(track, (p) => {
    at.current = p;
    const u = Math.min(1, Math.max(0, (p - START) / (END - START))) * walk.length;
    setActive(walk.marks.findLastIndex((m) => u >= m));
  });

  // skala terbesar yang muat dengan piksel perangkat bulat, jadi semua piksel sama besar
  useLayoutEffect(() => {
    const box = figure.current;
    const cv = canvas.current;
    const caption = box?.querySelector("figcaption");
    if (!box || !cv || !caption) return;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = walk.w * 16;
      const h = walk.h * 16;
      // 12 = jarak ke baris status di bawahnya (gap-3)
      const room = reduce ? Infinity : box.clientHeight - caption.offsetHeight - 12;
      const s = Math.max(1, Math.floor(Math.min(box.clientWidth / w, room / h) * dpr)) / dpr;
      box.style.setProperty("--w", `${w * s}px`);
      box.style.setProperty("--h", `${h * s}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [walk, reduce]);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || !kit) return;
    ctx.imageSmoothingEnabled = false;
    let drawn = "";
    let counted = -1;
    const paint = (clock: number) => {
      const p = reduce ? 1 : Math.min(1, Math.max(0, (at.current - START) / (END - START)));
      const u = p * walk.length;
      const f = walkFrame(walk, u, clock);
      if (f.key === drawn) return;
      drawn = f.key;
      drawWalk(kit, ctx, walk, f, clock);
      const { steps, mapped } = tally(walk, u);
      if (steps * 1000 + mapped === counted || !status.current) return;
      counted = steps * 1000 + mapped;
      const [a, b] = status.current.querySelectorAll("[data-n]");
      a.textContent = String(steps);
      b.textContent = `${mapped}%`;
    };
    paint(0);
    if (reduce) return;
    let unsub: (() => void) | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) unsub ??= onTick((_, clock) => paint(clock));
      else {
        unsub?.();
        unsub = null;
      }
    });
    io.observe(cv);
    return () => {
      io.disconnect();
      unsub?.();
    };
  }, [kit, walk, reduce]);

  return (
    <div ref={track} className="relative h-[460svh] motion-reduce:h-auto">
      <div
        className={cn(
          "sticky top-0 mx-auto flex h-svh w-full max-w-site flex-col justify-center gap-3 px-4 pt-[4.5rem] sm:px-6 lg:px-8 lg:pt-20 [@media(min-height:45rem)]:gap-5",
          // mobile: bar bawah menutupi 72px terakhir
          "pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10",
          // 15rem di lg: menyisakan 672px, pas untuk labirin lebar pada skala 2×
          "lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[1fr_auto_1fr] lg:gap-x-6 lg:gap-y-0 xl:grid-cols-[20rem_minmax(0,1fr)] xl:gap-x-12",
          // HP mendatar: dua kolom juga, karena canvas di atas keterangan tidak muat
          "[@media(min-width:35rem)_and_(max-height:30rem)]:grid [@media(min-width:35rem)_and_(max-height:30rem)]:grid-cols-2 [@media(min-width:35rem)_and_(max-height:30rem)]:grid-rows-[1fr_auto_1fr] [@media(min-width:35rem)_and_(max-height:30rem)]:gap-x-6 [@media(min-width:35rem)_and_(max-height:30rem)]:gap-y-0 md:[@media(min-width:35rem)_and_(max-height:30rem)]:pb-4",
          "motion-reduce:static motion-reduce:h-auto motion-reduce:gap-8",
        )}
      >
        <div className="order-1 lg:self-end lg:pb-8 [@media(min-width:35rem)_and_(max-height:30rem)]:self-end [@media(min-width:35rem)_and_(max-height:30rem)]:pb-3">{intro}</div>

        <figure
          ref={figure}
          className="order-2 flex min-h-0 flex-1 flex-col items-center justify-center gap-3 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:h-full lg:items-end motion-reduce:max-h-none motion-reduce:flex-none max-lg:max-h-[calc(100vw*1.2+2rem)] sm:max-lg:max-h-[calc(100vw*0.62+2rem)] [@media(min-width:35rem)_and_(max-height:30rem)]:col-start-2 [@media(min-width:35rem)_and_(max-height:30rem)]:row-span-3 [@media(min-width:35rem)_and_(max-height:30rem)]:row-start-1 [@media(min-width:35rem)_and_(max-height:30rem)]:h-full"
        >
          <canvas
            ref={canvas}
            width={walk.w * 16}
            height={walk.h * 16}
            role="img"
            aria-label="A sample maze seen from above. The cells next to the robot are lit, the cells it already passed are drawn as a blueprint, and everything else is dark."
            className="pixelated block h-(--h) w-(--w) shrink-0"
          />
          <figcaption className="flex w-full flex-wrap items-baseline justify-between gap-x-2 gap-y-1 sm:w-(--w) text-sm text-muted-foreground [@media(min-width:35rem)_and_(max-height:30rem)]:w-full">
            <span>{note}</span>
            <span ref={status} className="tabular-nums">
              <span className="max-sm:hidden [@media(min-width:35rem)_and_(max-height:30rem)]:hidden">
                steps <span data-n className="text-sand">0</span> ·{" "}
              </span>
              mapped <span data-n className="text-sand">0%</span>
            </span>
          </figcaption>
        </figure>

        {/* semua keterangan menempati kotak yang sama, jadi tingginya tetap dan canvas tidak bergeser */}
        <ol className="order-3 grid motion-reduce:gap-6 lg:col-start-1 lg:row-start-2 [@media(min-width:35rem)_and_(max-height:30rem)]:col-start-1 [@media(min-width:35rem)_and_(max-height:30rem)]:row-start-2">
          {captions.map(({ title, text }, i) => (
            <li
              key={title}
              className={cn(
                "col-start-1 row-start-1 flex flex-col gap-2 transition-[opacity,translate] duration-200 ease-out motion-reduce:col-auto motion-reduce:row-auto motion-reduce:translate-none motion-reduce:opacity-100 motion-reduce:transition-none lg:gap-4",
                i === active ? "delay-75" : "opacity-0",
                i < active && "-translate-y-3",
                i > active && "translate-y-3",
              )}
            >
              <h3 className="font-pixel text-base leading-tight text-balance text-sand sm:text-2xl [@media(min-width:35rem)_and_(max-height:30rem)]:text-base">{title}</h3>
              <p className="max-w-[46ch] text-base leading-relaxed text-pretty">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
