/** Bagian mesin sortir yang dipakai dua kali: di ruangan langsung (room.ts) dan di cerita (story.ts). */
import { ctx2d, mkc } from "@/lib/farm/art";
import { K, box } from "@/lib/mail/palette";

type Ctx = CanvasRenderingContext2D;

/** Ban berjalan dari tepi kiri sampai `end`. `off` 0..7 = geseran ruasnya. */
export function drawBelt(c: Ctx, by: number, end: number, off: number) {
  box(c, K.ink, 0, by - 1, end + 1, 18);
  for (let x = off - 8; x < end; x += 8) {
    box(c, K.belt, Math.max(0, x), by, Math.min(end, x + 8) - Math.max(0, x), 4);
    if (x + 2 > 0) box(c, K.tread, Math.max(0, x), by, Math.min(2, x + 2), 4);
  }
  box(c, K.steel, 0, by + 4, end, 5);
  box(c, K.steelHi, 0, by + 4, end, 1);
  box(c, K.steelLo, 0, by + 8, end, 1);
  const r = Math.floor(off / 2) % 4;
  for (let x = end - 10; x > -8; x -= 16) {
    box(c, K.steelLo, x, by + 10, 7, 6);
    box(c, "#b7bcc6", x + 1 + (r === 1 || r === 2 ? 3 : 0), by + 11 + (r > 1 ? 2 : 0), 2, 2);
  }
  for (let x = end - 24; x > 0; x -= 100) {
    box(c, K.ink, x, by + 17, 4, 33);
    box(c, K.steelLo, x + 1, by + 17, 2, 31);
    box(c, K.ink, x - 3, by + 46, 10, 4);
  }
}

/**
 * Tabung kaca: pipa tegak dari ujung ban (`bottom`) ke `top`, lalu belok masuk ke samping kotak masuk
 * di `to`. Surat digambar di antara `glass` dan `front`.
 */
export function paintTube(w: number, h: number, { x, top, bottom, to }: { x: number; top: number; bottom: number; to: number }) {
  const glass = mkc(w, h);
  const g = ctx2d(glass);
  box(g, K.ink, x, top - 1, 17, bottom - top + 2);
  box(g, K.ink, x, top - 1, to - x + 1, 17);
  g.clearRect(x + 1, top, 15, bottom - top + 2);
  g.clearRect(x + 1, top, to - x, 15);
  for (let q = top; q <= bottom; q++)
    for (let i = x + 1; i < (q < top + 15 ? to : x + 16); i++) {
      g.fillStyle = (i + q) & 1 ? "rgba(214,238,248,0.42)" : "rgba(214,238,248,0.2)";
      g.fillRect(i, q, 1, 1);
    }

  const front = mkc(w, h);
  const f = ctx2d(front);
  f.fillStyle = "rgba(255,255,255,0.62)";
  f.fillRect(x + 3, top + 4, 1, bottom - top - 6);
  f.fillStyle = "rgba(255,255,255,0.32)";
  f.fillRect(x + 5, top + 4, 1, bottom - top - 6);
  f.fillRect(x + 5, top + 2, to - x - 6, 1);
  // sambungan pipa
  for (let q = bottom - 22; q > top + 24; q -= 34) {
    box(f, K.ink, x - 1, q, 19, 4);
    box(f, K.steel, x, q + 1, 17, 2);
    box(f, K.steelHi, x, q + 1, 17, 1);
  }
  box(f, K.ink, x - 2, bottom - 1, 21, 5);
  box(f, K.steel, x - 1, bottom, 19, 3);
  box(f, K.steelHi, x - 1, bottom, 19, 1);
  return { glass, front };
}

/** Jarum jam dinding, menunjuk waktu setempat pengunjung. */
export function drawHands(c: Ctx, x: number, y: number) {
  const now = new Date();
  const min = now.getMinutes();
  const hand = (turn: number, len: number, color: string) => {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    for (let i = 0; i <= len; i++) box(c, color, Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i), 1, 1);
  };
  hand(((now.getHours() % 12) + min / 60) / 12, 3, K.ink);
  hand(min / 60, 5, K.redLo);
}
