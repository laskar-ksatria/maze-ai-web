"use client";

import { useEffect, useRef } from "react";
import { onTick } from "@/lib/kit/ticker";
import { useKit, useReducedMotion } from "@/lib/hooks";
import { measureStage, sizeCanvas } from "@/lib/scene/measure";
import type { Diorama } from "@/lib/scene/diorama";

/**
 * Dunia yang sama dengan hero, seluruhnya malam: penutup halaman di footer. Baru dibuat saat
 * footer mendekati layar. Posisinya diukur dari elemen induk (lib/scene/measure.ts).
 */
export function NightScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { kit } = useKit();
  const reduce = useReducedMotion();

  useEffect(() => {
    const cv = ref.current;
    const box = cv?.parentElement;
    const ctx = cv?.getContext("2d");
    if (!cv || !box || !ctx || !kit) return;
    let dead = false;
    let scene: Diorama | null = null;
    let s = 2;
    let w = 0;
    let h = 0;
    let born = -1;
    let pointer: { x: number; y: number } | null = null;
    let unsub: (() => void) | null = null;

    const layout = () => {
      if (!scene) return;
      const m = measureStage(box);
      s = m.s;
      w = m.stage.w;
      h = m.stage.h;
      sizeCanvas(cv, m.stage, s);
      scene.layout(m.stage);
      if (reduce) draw(0, 2400);
    };
    const draw = (dt: number, clock: number) => {
      if (born < 0) born = clock;
      scene?.draw(ctx, dt, clock, { seam: w + 999, pointer, scroll: 0, reveal: reduce ? 1 : Math.min(1, (clock - born) / 620) });
    };

    let visible = false;
    const io = new IntersectionObserver(
      async ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          unsub?.();
          unsub = null;
          return;
        }
        const { Diorama } = await import("@/lib/scene/diorama");
        // footer bisa sudah lewat lagi selama modulnya dimuat
        if (dead || !visible) return;
        if (!scene) {
          scene = new Diorama(ctx, kit);
          layout();
        }
        if (!reduce) unsub ??= onTick(draw);
      },
      { rootMargin: "240px" },
    );
    io.observe(box);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      if (!scene || (Math.ceil(box.clientWidth / s) === w && Math.ceil(box.clientHeight / s) === h)) return;
      clearTimeout(pending);
      pending = setTimeout(layout, 120);
    });
    ro.observe(box);
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const b = box.getBoundingClientRect();
      pointer = { x: (e.clientX - b.left) / s, y: (e.clientY - b.top) / s };
    };
    const leave = () => {
      pointer = null;
    };
    box.addEventListener("pointermove", move, { passive: true });
    box.addEventListener("pointerleave", leave);
    return () => {
      dead = true;
      clearTimeout(pending);
      io.disconnect();
      ro.disconnect();
      unsub?.();
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
    };
  }, [kit, reduce]);

  return <canvas ref={ref} aria-hidden className="pixelated pointer-events-none absolute top-0 left-0 -z-10 block" />;
}
