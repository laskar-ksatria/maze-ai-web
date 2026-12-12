"use client";

import { useEffect, useRef, type CanvasHTMLAttributes, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { getClock, onTick } from "@/lib/kit/ticker";

export type PaintFn = (ctx: CanvasRenderingContext2D, clock: number) => void;

/**
 * Menggambar ke canvas tiap frame, tapi baru mulai saat canvas mendekati layar (aset kebun
 * dibuat saat itu, bukan saat halaman dimuat) dan berhenti di luar layar.
 * live=false: satu frame diam di `still` (mis. reduced motion).
 */
export function useCanvasTicker(ref: RefObject<HTMLCanvasElement | null>, paint: PaintFn, live = true, still = 0) {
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
        if (!live) {
          if (entry.isIntersecting) {
            draw(still);
            io.disconnect();
          }
          return;
        }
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
  }, [ref, live, still]);
}

type Props = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "width" | "height"> & {
  width: number;
  height: number;
  /** Teks alternatif canvas (dibacakan screen reader). */
  label: string;
  draw: PaintFn;
  live?: boolean;
  still?: number;
};

/** Canvas pixel art Farm AI berukuran tetap, diskalakan oleh CSS tanpa smoothing. */
export function FarmCanvas({ width, height, label, draw, live = true, still = 0, className, ...rest }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvasTicker(ref, draw, live, still);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className={cn("pixelated block", className)}
      {...rest}
    />
  );
}
