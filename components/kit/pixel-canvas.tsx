"use client";

import { useEffect, useRef, type CanvasHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { ensureKit, type Kit } from "@/lib/kit/kit";
import { getClock, onTick } from "@/lib/kit/ticker";
import { useKit, useReducedMotion } from "@/lib/hooks";

export type DrawFn = (ctx: CanvasRenderingContext2D, kit: Kit, clock: number) => void;

type Props = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "width" | "height"> & {
  width: number;
  height: number;
  draw: DrawFn;
  /** Teks alternatif canvas (dibacakan screen reader). */
  label: string;
  /** false = gambar sekali (statis), digambar ulang saat redrawKey berubah. */
  animate?: boolean;
  /** "decorative" berhenti di frozenAt bila pengguna memilih reduced motion. */
  motion?: "decorative" | "essential";
  frozenAt?: number;
  redrawKey?: unknown;
  wrapperClassName?: string;
  /** Canvas kecil: status muat/error cukup berupa blok warna. */
  compact?: boolean;
};

/**
 * Canvas pixel-art: memuat kit, menampilkan skeleton/error, dan hanya
 * berlangganan frame ketika terlihat di layar.
 */
export function PixelCanvas({
  width,
  height,
  draw,
  label,
  animate = true,
  motion = "decorative",
  frozenAt = 0,
  redrawKey,
  className,
  wrapperClassName,
  compact = false,
  ...rest
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  const state = useKit();
  const reduce = useReducedMotion();
  const kit = state.kit;
  const live = animate && !(reduce && motion === "decorative");

  useEffect(() => {
    drawRef.current = draw;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !kit) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const paint = (clock: number) => drawRef.current(ctx, kit, clock);

    paint(live ? getClock() : frozenAt);
    if (!live) return;

    let unsub: (() => void) | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !unsub) unsub = onTick((_, clock) => paint(clock));
        else if (!entry.isIntersecting && unsub) {
          unsub();
          unsub = null;
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(canvas);
    return () => {
      io.disconnect();
      unsub?.();
    };
  }, [kit, live, frozenAt, redrawKey]);

  return (
    <div className={cn("relative", wrapperClassName)}>
      <canvas
        ref={ref}
        width={width}
        height={height}
        role="img"
        aria-label={label}
        className={cn("pixelated block", className)}
        {...rest}
      />
      {compact && state.status !== "ready" && (
        <div
          aria-hidden
          title={state.error ?? undefined}
          className={cn(
            "absolute inset-0",
            state.status === "error" ? "bg-coral/30" : "bg-panel-2 motion-safe:animate-pulse-px",
          )}
        />
      )}
      {!compact && state.status === "loading" && (
        <div aria-hidden className="absolute inset-0 grid place-items-center bg-panel/60">
          <span className="flex gap-1">
            <i className="size-2 bg-steel motion-safe:animate-pulse-px" />
            <i className="size-2 bg-steel motion-safe:animate-pulse-px [animation-delay:200ms]" />
            <i className="size-2 bg-steel motion-safe:animate-pulse-px [animation-delay:400ms]" />
          </span>
        </div>
      )}
      {!compact && state.status === "error" && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-panel/90 p-2 text-center"
        >
          <span className="text-xs text-coral break-all">{state.error}</span>
          <button
            type="button"
            onClick={() => ensureKit()}
            className="min-h-11 px-3 text-sm text-amber underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-amber active:text-butter"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
