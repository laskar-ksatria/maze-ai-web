/** Yang bergerak di bangunan-bangunan doors.ts. `X` = tengah bangunan, `gy` = garis tanah. */
import { exitFrame, tile, type Kit } from "@/lib/kit/kit";
import { K, box } from "@/lib/mail/palette";
import { DOOR_H, DOOR_W, POST_WINDOWS } from "@/lib/scene/doors";
import type { Glow } from "@/lib/scene/lantern";
import { MAZE } from "@/lib/scene/sky";

/* ── gerbang labirin ── */

const flicker = (clock: number) => [0, 1, 0, -1, 1, 0, 0, -2][Math.floor(clock / 140) % 8];

/** Cahaya di gerbang: lorongnya, dua obor, dan pintu keluar. (x, y) = kaki tengah gerbang di gambar tanah. */
export function gateGlows(x: number, y: number, clock: number): Glow[] {
  const f = flicker(clock);
  return [
    { x, y: y - 18, r: 58 + f },
    { x: x - 56, y: y - 62, r: 34 - f },
    { x: x + 56, y: y - 62, r: 34 + f },
    { x, y: y - 62, r: 26, power: 0.9 },
  ];
}

/** Yang menyala sendiri: api kedua obor dan pintu keluar. */
export function drawGateFire(c: CanvasRenderingContext2D, kit: Kit, X: number, gy: number, clock: number) {
  const beat = Math.floor(clock / 140);
  for (const s of [-1, 1]) {
    const x = X + s * 56;
    const y = gy - 64 + ((beat + (s > 0 ? 3 : 0)) % 3 === 0 ? 1 : 0);
    box(c, MAZE.night, x - 3, y, 6, 7);
    box(c, "#f08a3c", x - 2, y, 4, 7);
    box(c, "#f08a3c", x - 1, y - 2, 2, 2);
    box(c, MAZE.butter, x - 1, y + 2, 2, 5);
  }
  tile(kit, c, exitFrame(kit, clock), X - 8, gy - 70);
}

/* ── kantor pos ── */

/** kotak pos merah, jarak dari tengah pintu */
export const PILLAR = 64;
/** lama satu lemparan surat, ms */
const FLY = 760;

/** Jendela yang sedang menyala. `lit` seurut POST_WINDOWS. */
export function drawPostWindows(c: CanvasRenderingContext2D, X: number, gy: number, lit: readonly (number | boolean)[]) {
  POST_WINDOWS.forEach(([x, y, w, h], i) => {
    if (!lit[i]) return;
    const wx = X - DOOR_W / 2 + x;
    const wy = gy - DOOR_H + y;
    box(c, K.gold, wx + 1, wy + 1, w - 2, h - 2);
    box(c, "#ffe7a8", wx + 1, wy + 1, w - 2, 6);
    box(c, K.ink, wx + (w >> 1), wy, 1, h);
    box(c, K.ink, wx, wy + 8, w, 1);
  });
}

/** Jarum jam menara mengikuti jam pengunjung. */
export function drawClockHands(c: CanvasRenderingContext2D, X: number, gy: number) {
  const now = new Date();
  const hand = (turn: number, len: number, color: string) => {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    for (let i = 0; i <= len; i++) box(c, color, Math.round(X + Math.cos(a) * i), Math.round(gy - DOOR_H + 23 + Math.sin(a) * i), 1, 1);
  };
  hand(now.getMinutes() / 60, 5, K.ink);
  hand(((now.getHours() % 12) + now.getMinutes() / 60) / 12, 3, K.red);
}

/** Setiap `every` ms: surat melengkung dari tangan robot ke kotak pos merah, dengan jejak garis airmail. */
export function drawToss(c: CanvasRenderingContext2D, X: number, gy: number, clock: number, every: number) {
  const k = ((clock % every) - (every - FLY)) / FLY;
  if (k <= 0) return;
  const at = (t: number) => ({ x: X + 20 + (PILLAR - 20) * t, y: gy - 30 - Math.sin(t * Math.PI) * 30 + t * 5 });
  for (let i = 1; i <= 5; i++) {
    const t = k - i * 0.06;
    if (t <= 0) break;
    const p = at(t);
    box(c, i % 2 ? K.red : K.blue, Math.round(p.x), Math.round(p.y), i < 3 ? 2 : 1, i < 3 ? 2 : 1);
  }
  const p = at(k);
  const x = Math.round(p.x) - 6;
  const y = Math.round(p.y) - 4 + (Math.floor(k * 10) % 2);
  box(c, K.ink, x, y, 12, 9);
  box(c, K.paper, x + 1, y + 1, 10, 7);
  for (let i = 0; i < 5; i++) {
    box(c, K.crease, x + 1 + i, y + 1 + (i >> 1) + (i & 1), 1, 1);
    box(c, K.crease, x + 10 - i, y + 1 + (i >> 1) + (i & 1), 1, 1);
  }
  box(c, K.red, x + 5, y + 4, 2, 2);
}
