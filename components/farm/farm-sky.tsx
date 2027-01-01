"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/lib/hooks";
import { cn } from "@/lib/utils";

type Piece = { kind: "sun" } | { kind: "cloud"; seed: number };

/** Matahari atau awan pixel, digambar sekali. Ukurannya dari className. */
function SkyPiece({ className, size, ...piece }: Piece & { size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seed = piece.kind === "cloud" ? piece.seed : 0;
  const kind = piece.kind;
  const h = kind === "sun" ? size : Math.round(size * 0.42);

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    let dead = false;
    import("@/lib/scene/sky").then(({ makeCloud, makeSun }) => {
      if (dead) return;
      ctx.clearRect(0, 0, size, h);
      ctx.drawImage(kind === "sun" ? makeSun((size - 1) / 2) : makeCloud(seed, size), 0, 0);
    });
    return () => {
      dead = true;
    };
  }, [kind, seed, size, h]);

  return <canvas ref={ref} width={size} height={h} className={cn("pixelated block", className)} />;
}

/** `at` = posisi awalnya di lintasan, 0 kiri layar sampai 1 kanan */
const CLOUDS = [
  { seed: 27, size: 44, at: 0.24, top: "top-[calc(20*var(--band))]", box: "h-[calc(18*var(--band))] w-[calc(44*var(--band))]" },
  { seed: 12, size: 58, at: 0.52, top: "top-[calc(70*var(--band))]", box: "h-[calc(24*var(--band))] w-[calc(58*var(--band))]" },
  { seed: 33, size: 36, at: 0.8, top: "top-[calc(128*var(--band))]", box: "h-[calc(15*var(--band))] w-[calc(36*var(--band))]" },
];
const FROM = -24;
const SPAN = 130;
const DRIFT_MS = 170_000;

/** Awan yang melintas pelan. Posisi awalnya sudah ada di HTML, jadi animasinya mulai tanpa lompatan. */
function Cloud({ seed, size, at, top, box }: (typeof CLOUDS)[number]) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const drift = ref.current?.animate(
      { transform: [`translateX(${FROM}vw)`, `translateX(${FROM + SPAN}vw)`] },
      { duration: DRIFT_MS, iterations: Infinity, iterationStart: at },
    );
    return () => drift?.cancel();
  }, [reduce, at]);
  return (
    <div ref={ref} className={cn("absolute left-0", top)} style={{ transform: `translateX(${FROM + SPAN * at}vw)` }}>
      <SkyPiece kind="cloud" seed={seed} size={size} className={box} />
    </div>
  );
}

/**
 * Langit siang di belakang layar pertama. Birunya larut ke warna halaman dengan dither yang sama dengan
 * garis perpindahan halaman (edge-top.png / edge-bottom.png).
 */
export function FarmSky() {
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[min(100svh,58rem)] overflow-hidden bg-ice">
      <i className="absolute inset-x-0 top-0 h-[calc(32*var(--band))] bg-azure [mask:url(/assets/edge-bottom.png)_0_0/calc(4*var(--band))_100%_repeat-x]" />
      <SkyPiece
        kind="sun"
        size={61}
        className="absolute -top-[calc(12*var(--band))] -right-[calc(18*var(--band))] size-[calc(61*var(--band))] lg:right-auto lg:left-[56%]"
      />
      {CLOUDS.map((cloud) => (
        <Cloud key={cloud.seed} {...cloud} />
      ))}
      <i className="absolute inset-x-0 bottom-0 h-[calc(32*var(--band))] bg-background [mask:url(/assets/edge-top.png)_0_0/calc(4*var(--band))_100%_repeat-x]" />
    </div>
  );
}
