"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useReducedMotion, useScrub } from "@/lib/hooks";
import type { FarmDay as Scene } from "@/lib/farm/day";

/** Siang hari: frame diam untuk reduced motion. */
const NOON = 0.34;
/** ruang untuk bar aksi di bawah layar HP (ThumbBar) */
const BAR = 76;

/**
 * Panggung satu hari di kebun, selebar layar. Harinya mengikuti gulir melewati `[data-day]` di atasnya
 * (lib/farm/day.ts); canvas hanya digambar selama terlihat.
 */
export function FarmDay({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const track = useRef<HTMLElement | null>(null);
  const progress = useRef(0);
  const reduce = useReducedMotion();

  // efek ini harus lebih dulu dari useScrub, yang membaca elemennya
  useEffect(() => {
    track.current = canvas.current?.closest<HTMLElement>("[data-day]") ?? null;
  }, []);
  useScrub(track, (p) => {
    progress.current = p;
  });

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    let dead = false;
    let visible = false;
    let scene: Scene | null = null;
    let unsub: (() => void) | null = null;
    let last = progress.current;
    let way: -1 | 0 | 1 = 0;
    let still = 0;

    const layout = (Day: typeof Scene) => {
      const { clientWidth: W, clientHeight: H } = cv;
      if (!W || !H) return;
      const s = Math.min(6, Math.max(3, Math.round(W / 288)));
      const w = Math.ceil(W / s);
      const h = Math.ceil(H / s);
      if (scene && cv.width === w && cv.height === h) return;
      cv.width = w;
      cv.height = h;
      const bar = window.innerWidth < 768 && !reduce ? Math.round(BAR / s) : 0;
      scene = new Day(w, h, 15 + bar);
      if (reduce) scene.draw(ctx, NOON, 0, 1);
    };
    const frame = (dt: number, clock: number) => {
      const p = progress.current;
      // berjalan selama digulir; berhenti sebentar setelahnya baru kembali bekerja
      if (Math.abs(p - last) > 0.0002) {
        way = p > last ? 1 : -1;
        still = 0;
      } else if ((still += dt) > 180) way = 0;
      last = p;
      scene?.draw(ctx, p, clock, way);
    };

    let ro: ResizeObserver | undefined;
    const io = new IntersectionObserver(
      async ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          unsub?.();
          unsub = null;
          return;
        }
        const { FarmDay: Day } = await import("@/lib/farm/day");
        if (dead || !visible) return;
        if (!ro) {
          layout(Day);
          ro = new ResizeObserver(() => layout(Day));
          ro.observe(cv);
        }
        if (!reduce) unsub ??= onTick(frame);
      },
      { rootMargin: "300px" },
    );
    io.observe(cv);
    return () => {
      dead = true;
      io.disconnect();
      ro?.disconnect();
      unsub?.();
    };
  }, [reduce]);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="A day on the farm: the sun crosses the sky, crops grow, and the robot walks home and goes to sleep."
      className={cn("pixelated block size-full bg-ice", className)}
    />
  );
}
