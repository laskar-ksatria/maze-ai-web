"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useReducedMotion } from "@/lib/hooks";

type Piece = { kind: "sun" } | { kind: "cloud"; seed: number };

/** Matahari atau awan pixel, digambar sekali saat mendekati layar. Ukurannya dari className. */
export function SkyPiece({ className, size, ...piece }: Piece & { size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seed = piece.kind === "cloud" ? piece.seed : 0;
  const kind = piece.kind;
  const h = kind === "sun" ? size : Math.round(size * 0.42);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    let dead = false;
    const io = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const { makeCloud, makeSun } = await import("@/lib/scene/sky");
        if (dead) return;
        ctx.clearRect(0, 0, size, h);
        ctx.drawImage(kind === "sun" ? makeSun((size - 1) / 2) : makeCloud(seed, size), 0, 0);
      },
      { rootMargin: "600px" },
    );
    io.observe(cv);
    return () => {
      dead = true;
      io.disconnect();
    };
  }, [kind, seed, size, h]);

  return <canvas ref={ref} aria-hidden width={size} height={h} className={cn("pixelated block", className)} />;
}

/**
 * Ladang di cakrawala, selebar layar. Tanamannya tumbuh dari bibit sampai siap panen mengikuti
 * posisi gulir, lalu terus bergoyang tertiup angin. Reduced motion: langsung dewasa, diam.
 */
export function FarmHorizon({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    let dead = false;
    let unsub: (() => void) | null = null;
    let stop = () => {};

    (async () => {
      const { FIELD_H, drawField, paintField } = await import("@/lib/scene/field");
      if (dead) return;
      let back: HTMLCanvasElement | null = null;
      let w = 0;
      const fit = () => {
        const px = cv.clientHeight / FIELD_H || 3;
        const next = Math.ceil(cv.clientWidth / px);
        if (next === w) return;
        w = next;
        cv.width = w;
        cv.height = FIELD_H;
        ctx.imageSmoothingEnabled = false;
        back = paintField(w);
        if (reduce) drawField(ctx, back, w, 1, 0);
      };
      const io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            fit();
            if (reduce || unsub) return;
            unsub = onTick((_, clock) => {
              if (!back) return;
              const vh = window.innerHeight;
              const grown = (vh - cv.getBoundingClientRect().top) / (vh * 0.62);
              drawField(ctx, back, w, Math.min(1, Math.max(0, grown)), clock);
            });
          } else {
            unsub?.();
            unsub = null;
          }
        },
        { rootMargin: "200px" },
      );
      io.observe(cv);
      const ro = new ResizeObserver(() => back && fit());
      ro.observe(cv);
      stop = () => {
        io.disconnect();
        ro.disconnect();
      };
    })();

    return () => {
      dead = true;
      stop();
      unsub?.();
    };
  }, [reduce]);

  return <canvas ref={ref} aria-hidden className={cn("pixelated block w-full", className)} />;
}
