"use client";

import { useEffect, useRef } from "react";
import { spr, tile, wallMask } from "@/lib/kit/kit";
import { onTick } from "@/lib/kit/ticker";
import { carveMaze } from "@/lib/maze/sim";
import { useKit, useReducedMotion } from "@/lib/hooks";

const CELL = 32; // 1 tile 16px tampil 2×
const RADIUS = 2.3;
const FADE_MS = 2600;
const IDLE_MS = 3500;

/**
 * Latar hero: labirin blueprint yang tersembunyi kabut. Kursor (atau autopilot
 * di layar sentuh) "memetakan" sel di sekitarnya, lalu sel memudar lagi.
 */
export function HeroMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { kit } = useKit();
  const reduce = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || !kit || reduce) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const T = kit.tiles;
    let cols = 0;
    let rows = 0;
    let grid: number[][] = [];
    let life = new Float32Array(0);
    let dots = new Float32Array(0);
    const alive = new Set<number>();
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let px = -10;
    let py = -10;
    let lastMove = -Infinity;
    let visible = false;
    let unsub: (() => void) | null = null;
    let lastCell = -1;
    // area autopilot (pecahan lebar/tinggi): jauhi kolom teks supaya tetap terbaca
    let box = [0.5, 0.98, 0.08, 0.92];

    const resize = () => {
      const r = host.getBoundingClientRect();
      box = r.width >= 1024 ? [0.5, 0.98, 0.08, 0.92] : [0.04, 0.96, 0.66, 0.97];
      cols = Math.max(5, Math.ceil(r.width / CELL) | 1);
      rows = Math.max(5, Math.ceil(r.height / CELL) | 1);
      canvas.width = cols * 16;
      canvas.height = rows * 16;
      canvas.style.width = `${cols * CELL}px`;
      canvas.style.height = `${rows * CELL}px`;
      ctx.imageSmoothingEnabled = false;
      grid = carveMaze(11, cols, rows, Math.floor((cols * rows) / 30)).grid;
      life = new Float32Array(cols * rows);
      dots = new Float32Array(cols * rows);
      alive.clear();
    };

    const wall = (x: number, y: number) => x < 0 || y < 0 || x >= cols || y >= rows || grid[y][x] === 1;

    const reveal = (fx: number, fy: number) => {
      const cx = Math.floor(fx);
      const cy = Math.floor(fy);
      const R = Math.ceil(RADIUS);
      for (let y = cy - R; y <= cy + R; y++) {
        for (let x = cx - R; x <= cx + R; x++) {
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const d = Math.hypot(x + 0.5 - fx, y + 0.5 - fy);
          if (d > RADIUS) continue;
          const i = y * cols + x;
          life[i] = Math.max(life[i], 1.15 - d / (RADIUS * 2.2));
          alive.add(i);
        }
      }
      if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) {
        const i = cy * cols + cx;
        if (i !== lastCell && grid[cy][cx] !== 1) {
          dots[i] = 1;
          alive.add(i);
        }
        lastCell = i;
      }
    };

    const frame = (dt: number, clock: number) => {
      const now = performance.now();
      const auto = !fine || now - lastMove > IDLE_MS;
      if (auto) {
        // autopilot: kurva Lissajous pelan; di-lerp supaya tidak melompat dari posisi kursor
        const [x0, x1, y0, y1] = box;
        const tx = cols * ((x0 + x1) / 2 + ((x1 - x0) / 2) * Math.sin(clock * 0.00023));
        const ty = rows * ((y0 + y1) / 2 + ((y1 - y0) / 2) * Math.sin(clock * 0.00037 + 1.3));
        const k = px < -5 ? 1 : Math.min(1, dt / 450);
        px += (tx - px) * k;
        py += (ty - py) * k;
      }
      if (auto || now - lastMove < 60) reveal(px, py);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const i of alive) {
        life[i] -= dt / FADE_MS;
        dots[i] = Math.max(0, dots[i] - dt / (FADE_MS * 1.6));
        if (life[i] <= 0 && dots[i] <= 0) {
          life[i] = 0;
          alive.delete(i);
          continue;
        }
        const x = i % cols;
        const y = (i / cols) | 0;
        // alpha dikuantisasi 4 langkah supaya pudarnya terasa "pixel"
        const a = Math.ceil(Math.min(1, life[i] * 1.6) * 4) / 4;
        if (a > 0) {
          ctx.globalAlpha = a;
          if (grid[y][x] === 1) {
            const m = wallMask(wall(x, y - 1), wall(x + 1, y), wall(x, y + 1), wall(x - 1, y));
            tile(kit, ctx, T.blueprint.wall[m], x * 16, y * 16);
          } else {
            tile(kit, ctx, T.blueprint.floor[(x * 7 + y * 3) % 11 === 0 ? 1 : 0], x * 16, y * 16);
          }
        }
        if (dots[i] > 0) {
          ctx.globalAlpha = Math.ceil(dots[i] * 4) / 4;
          spr(kit, ctx, "trail_2", 0, x * 16 + 6, y * 16 + 6);
        }
      }
      ctx.globalAlpha = 1;

      // berhenti total saat tidak ada yang perlu digambar
      if (!auto && !alive.size && unsub) {
        unsub();
        unsub = null;
      }
    };

    const wake = () => {
      if (visible && !unsub) unsub = onTick(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = canvas.getBoundingClientRect();
      px = (e.clientX - r.left) / CELL;
      py = (e.clientY - r.top) / CELL;
      lastMove = performance.now();
      wake();
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(host);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else if (unsub) {
        unsub();
        unsub = null;
      }
    });
    io.observe(host);
    host.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", onMove);
      unsub?.();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [kit, reduce]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pixelated pointer-events-none absolute top-0 left-0 -z-10 opacity-35 lg:opacity-50 [mask-image:linear-gradient(to_bottom,black_65%,transparent)]"
    />
  );
}
