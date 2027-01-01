"use client";

import { useEffect, useRef, type RefObject } from "react";
import { getClock, onTick } from "@/lib/kit/ticker";

type PaintFn = (ctx: CanvasRenderingContext2D, clock: number) => void;

/**
 * Menggambar ke canvas tiap frame, tapi baru mulai saat canvas mendekati layar (aset kebun
 * dibuat saat itu, bukan saat halaman dimuat) dan berhenti di luar layar.
 */
export function useCanvasTicker(ref: RefObject<HTMLCanvasElement | null>, paint: PaintFn) {
  const paintRef = useRef(paint);

  useEffect(() => {
    paintRef.current = paint;
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const draw = (clock: number) => {
      // mengubah ukuran canvas mereset state context, jadi diset ulang tiap frame
      ctx.imageSmoothingEnabled = false;
      paintRef.current(ctx, clock);
    };

    let unsub: (() => void) | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !unsub) {
          draw(getClock());
          unsub = onTick((_, clock) => draw(clock));
        } else if (!entry.isIntersecting && unsub) {
          unsub();
          unsub = null;
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(canvas);
    return () => {
      io.disconnect();
      unsub?.();
    };
  }, [ref]);
}
