/** Meteran peluang spam: hijau sampai ambang model, lalu merah. */
import { ctx2d, mkc } from "@/lib/farm/art";
import { K, box } from "@/lib/mail/palette";

export const DIAL_W = 80;
export const DIAL_H = 45;
const CX = 40;
const CY = 41;

const angle = (p: number) => Math.PI * (0.96 - p * 0.92);

const faces = new Map<number | null, HTMLCanvasElement>();

/** `threshold` null = keputusan aturan cadangan, yang tidak memakai ambang: pitanya polos. */
function face(threshold: number | null) {
  const hit = faces.get(threshold);
  if (hit) return hit;
  const cv = mkc(DIAL_W, DIAL_H);
  const c = ctx2d(cv);
  for (let y = 0; y < DIAL_H; y++)
    for (let x = 0; x < DIAL_W; x++) {
      const dx = x + 0.5 - CX;
      const dy = CY - (y + 0.5);
      const r = Math.hypot(dx, dy);
      if (dy < -1 || r > 40) continue;
      const v = (0.96 - Math.atan2(Math.max(0, dy), dx) / Math.PI) / 0.92;
      const out = v < 0 || v > 1;
      const zone = threshold === null ? [K.paper, K.crease] : v < threshold ? [K.greenHi, K.green] : [K.redHi, K.red];
      const color =
        r > 38 ? K.ink
        : r > 28 ? (out ? K.ink : zone[r > 36 ? 0 : 1])
        : r > 26.6 ? K.ink
        : K.paper;
      box(c, color, x, y, 1, 1);
    }
  const tick = (v: number, r0: number, r1: number, color: string) => {
    const a = angle(v);
    for (let r = r0; r <= r1; r += 0.5) box(c, color, Math.round(CX + Math.cos(a) * r - 0.5), Math.round(CY - Math.sin(a) * r - 0.5), 1, 1);
  };
  for (let i = 0; i <= 10; i++) tick(i / 10, i % 5 ? 23 : 21, 25, K.crease);
  if (threshold !== null) {
    // ambang: satu garis tinta menembus seluruh pita warna
    tick(threshold, 20, 38, K.ink);
    tick(threshold + 0.008, 20, 38, K.ink);
  }
  faces.set(threshold, cv);
  return cv;
}

/** Jarum menunjuk peluang `p` 0..1; boleh sedikit melampaui selama berayun. */
export function drawDial(c: CanvasRenderingContext2D, p: number, threshold: number | null) {
  c.clearRect(0, 0, DIAL_W, DIAL_H);
  c.drawImage(face(threshold), 0, 0);
  const a = angle(Math.min(1.04, Math.max(-0.04, p)));
  for (let r = 0; r <= 33; r += 0.5) {
    const x = Math.round(CX + Math.cos(a) * r);
    const y = Math.round(CY - Math.sin(a) * r);
    box(c, r > 25 ? K.redLo : K.ink, x - 1, y - 1, 2, 2);
  }
  box(c, K.ink, CX - 4, CY - 4, 8, 8);
  box(c, K.gold, CX - 2, CY - 3, 4, 4);
  box(c, K.ink, 0, CY + 1, DIAL_W, 3);
}
