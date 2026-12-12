/** Benda langit pixel art dari kode: bulan, matahari dan sinarnya, awan, dan cahaya lentera. */
import { P as FARM, ctx2d, mkc } from "@/lib/farm/art";
import { bayer, dither, rng, vn } from "@/lib/farm/noise";

export type Rgb = readonly [number, number, number];
export const rgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Satu piksel ABGR (urutan byte ImageData), tidak tembus pandang. */
export const pack = (r: number, g: number, b: number) =>
  ((255 << 24) | (Math.min(255, b) << 16) | (Math.min(255, g) << 8) | Math.min(255, r)) >>> 0;

// Canvas tidak bisa memakai token Tailwind; ini warna yang sama dengan kit Maze di globals.css.
export const MAZE = {
  night: "#0d0f14",
  panel: "#151923",
  panel2: "#1b2030",
  wall: "#2b3347",
  steel: "#575a6f",
  dusk: "#a39cab",
  sand: "#d9d2c0",
  cream: "#f4ecd0",
  amber: "#ffb627",
  butter: "#ffe28a",
  sky: "#4cc9f0",
  lime: "#b8f27c",
} as const;

/** Gambar per piksel dari fungsi warna (null = transparan). `keep` menerima piksel mentahnya. */
export function paint(w: number, h: number, at: (x: number, y: number) => Rgb | null, keep?: (px: Uint32Array) => void) {
  const c = mkc(w, h);
  const x = ctx2d(c);
  const img = x.createImageData(w, h);
  const u = new Uint32Array(img.data.buffer);
  for (let y = 0; y < h; y++)
    for (let p = 0; p < w; p++) {
      const k = at(p, y);
      if (k) u[y * w + p] = pack(k[0], k[1], k[2]);
    }
  x.putImageData(img, 0, 0);
  keep?.(u);
  return c;
}

const CRATERS: [number, number, number][] = [
  [-0.46, -0.4, 0.2], [-0.18, 0.2, 0.27], [-0.64, 0.24, 0.13], [-0.2, -0.7, 0.12], [0.32, -0.2, 0.22],
  [0.5, 0.36, 0.16], [0.1, -0.5, 0.1], [-0.8, -0.1, 0.08], [0.06, 0.72, 0.11], [0.66, -0.46, 0.1],
];

export function makeMoon(R: number) {
  const [cream, sand, dusk, steel] = [MAZE.cream, MAZE.sand, MAZE.dusk, MAZE.steel].map(rgb);
  return paint(R * 2 + 1, R * 2 + 1, (p, q) => {
    const nx = (p - R) / R;
    const ny = (q - R) / R;
    const d = nx * nx + ny * ny;
    if (d > 1) return null;
    let L = 0.58 - (nx * 0.3 + ny * 0.42) + (vn(5, p / 8, q / 8) - 0.5) * 0.36 + dither(p, q) * 0.2;
    for (const [cx, cy, r] of CRATERS) {
      const e = Math.hypot(nx - cx, ny - cy) / r;
      if (e >= 1) continue;
      // dasar kawah gelap, bibir kanan bawah kena cahaya
      L += e > 0.74 && nx - cx + ny - cy > 0 ? 0.26 : -0.3;
    }
    return L > 0.96 ? cream : L > 0.66 ? sand : L > 0.3 ? dusk : steel;
  });
}

export function makeSun(R: number) {
  const [milk, butter, straw, ember] = [FARM.c, MAZE.butter, FARM.y, FARM.o].map(rgb);
  return paint(R * 2 + 1, R * 2 + 1, (p, q) => {
    const nx = (p - R) / R;
    const ny = (q - R) / R;
    const d = Math.sqrt(nx * nx + ny * ny);
    if (d > 1) return null;
    const L = 1 - d + dither(p, q) * 0.13 - (nx + ny) * 0.06;
    return L > 0.44 ? milk : L > 0.22 ? butter : L > 0.055 ? straw : ember;
  });
}

/** Sinar matahari: 12 baji yang memudar ke luar. `turn` 0..1 memutar satu jarak baji. */
export function makeRays(R: number, reach: number, turn: number) {
  const milk = rgb(FARM.c);
  const n = reach * 2 + 1;
  return paint(n, n, (p, q) => {
    const x = p - reach;
    const y = q - reach;
    const d = Math.sqrt(x * x + y * y);
    if (d < R + 3 || d > reach) return null;
    const a = (((Math.atan2(y, x) / (Math.PI * 2)) * 12 + turn + 12) % 1) - 0.5;
    if (Math.abs(a) > 0.21) return null;
    return (1 - (d - R) / (reach - R)) * 0.85 > bayer(p, q) ? milk : null;
  });
}

/** Cahaya lentera di udara: tiga cincin tembus pandang, batas antar cincin di-dither. */
export function makeAura(r: number) {
  const c = mkc(r * 2 + 1, r * 2 + 1);
  const x = ctx2d(c);
  const img = x.createImageData(c.width, c.height);
  const [R, G, B] = rgb(MAZE.amber);
  for (let q = 0; q < c.height; q++)
    for (let p = 0; p < c.width; p++) {
      const d = Math.hypot(p - r, q - r) / r + dither(p, q) * 0.1;
      const a = d < 0.42 ? 74 : d < 0.68 ? 42 : d < 0.95 ? 18 : 0;
      img.data.set([R, G, B, a], (q * c.width + p) * 4);
    }
  x.putImageData(img, 0, 0);
  return c;
}

export function makeCloud(seed: number, w: number) {
  const r = rng(seed);
  const h = Math.round(w * 0.42);
  const blobs: [number, number, number][] = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const rr = h * (0.3 + 0.3 * Math.sin(t * Math.PI)) * (0.85 + r() * 0.35);
    blobs.push([w * (0.14 + 0.72 * t), h - rr * 0.9, rr]);
  }
  const inside = (x: number, y: number) => y < h - 1 && blobs.some(([cx, cy, rr]) => (x - cx) ** 2 + (y - cy) ** 2 < rr * rr);
  const [white, milk, ice, azure] = ["#ffffff", FARM.c, FARM.i, FARM.a].map(rgb);
  return paint(w, h, (x, y) => {
    if (!inside(x, y)) return null;
    const t = y / h + dither(x, y) * 0.16;
    if (!inside(x, y - 2)) return white;
    return t < 0.52 ? white : t < 0.7 ? milk : t < 0.86 ? ice : azure;
  });
}
