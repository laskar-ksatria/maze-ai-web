"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { spr } from "@/lib/kit/kit";
import { onTick } from "@/lib/kit/ticker";
import { useKit, useReducedMotion } from "@/lib/hooks";

const GO_MS = 900;

// Chevron bawah 9×5 piksel; bayangan rust digeser 1 piksel seperti judul hero.
const CHEVRON: [number, number, number, number][] = [
  [0, 0, 2, 1],
  [7, 0, 2, 1],
  [1, 1, 2, 1],
  [6, 1, 2, 1],
  [2, 2, 2, 1],
  [5, 2, 2, 1],
  [3, 3, 3, 1],
  [4, 4, 1, 1],
];

function PixelChevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 6" width={40} height={24} shapeRendering="crispEdges" className={cn("block", className)}>
      {CHEVRON.map(([x, y, w, h]) => (
        <rect key={`s${x}${y}`} x={x + 1} y={y + 1} width={w} height={h} className="fill-rust" />
      ))}
      {CHEVRON.map(([x, y, w, h]) => (
        <rect key={`a${x}${y}`} x={x} y={y} width={w} height={h} className="fill-amber" />
      ))}
    </svg>
  );
}

/**
 * Robot pemandu yang melayang di tengah bawah layar (tablet & desktop).
 * Chevron di atasnya memantul; diklik, robot menghadap ke bawah dan halaman
 * turun ke demo. Seluruhnya hilang begitu peta di section demo muncul.
 */
export function HeroGuide({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoverRef = useRef(false);
  const goRef = useRef(0);
  const [hidden, setHidden] = useState(false);
  const { kit } = useKit();
  const reduce = useReducedMotion();

  // hilang begitu peta demo naik melewati posisi robot (±160px dari bawah layar).
  // Pakai scroll + rAF, bukan IntersectionObserver: IO tidak terpanggil saat peta
  // melompat dari atas layar ke bawah layar (mis. tombol "Back to top").
  useEffect(() => {
    const stage = document.querySelector("[data-demo-stage]");
    if (!stage) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      setHidden(stage.getBoundingClientRect().top < window.innerHeight - 160);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !kit) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const draw = (tag: string, t: number) => {
      ctx.clearRect(0, 0, 16, 16);
      spr(kit, ctx, tag, t, 0, 0);
    };

    if (reduce) {
      draw("idle", 0);
      return;
    }

    let unsub: (() => void) | null = null;
    const frame = (_: number, clock: number) => {
      const tag = performance.now() < goRef.current ? "walk_down" : hoverRef.current ? "win" : "idle";
      draw(tag, clock);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !unsub) unsub = onTick(frame);
      else if (!entry.isIntersecting && unsub) {
        unsub();
        unsub = null;
      }
    });
    io.observe(canvas);
    return () => {
      io.disconnect();
      unsub?.();
    };
  }, [kit, reduce]);

  const go = () => {
    goRef.current = performance.now() + GO_MS;
    document.getElementById("demo")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <div
      inert={hidden}
      className={cn(
        "fixed inset-x-0 bottom-6 z-30 justify-center transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none",
        hidden || !kit ? "pointer-events-none translate-y-4 opacity-0" : "opacity-100",
        className,
      )}
    >
      <button
        type="button"
        aria-label="Go to the demo"
        onClick={go}
        onPointerEnter={() => (hoverRef.current = true)}
        onPointerLeave={() => (hoverRef.current = false)}
        onFocus={() => (hoverRef.current = true)}
        onBlur={() => (hoverRef.current = false)}
        className="group flex cursor-pointer flex-col items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber active:scale-95"
      >
        <span aria-hidden className="relative mb-2 block h-11 w-10">
          <PixelChevron className="absolute top-2.5 left-0 motion-safe:animate-chevron" />
          <PixelChevron className="absolute top-2.5 left-0 motion-safe:animate-chevron motion-safe:[animation-delay:-800ms] motion-reduce:hidden" />
        </span>
        <span className="relative block size-16">
          <span aria-hidden className="absolute -bottom-1 left-1/2 h-1.5 w-10 -translate-x-1/2 bg-ink/70" />
          <canvas ref={canvasRef} width={16} height={16} className="pixelated relative block size-16" />
        </span>
      </button>
    </div>
  );
}
