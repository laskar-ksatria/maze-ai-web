/** Angka acak dan noise deterministik untuk Farm AI, dipakai simulasi dan pixel art. */

export type Rng = () => number;

/** mulberry32: seed yang sama selalu menghasilkan kebun yang sama. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hsh = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/** Hash 0..1 dari posisi + seed. */
export function h2(seed: number, x: number, y: number) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise halus 0..1. */
export function vn(seed: number, x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h2(seed, xi, yi);
  const b = h2(seed, xi + 1, yi);
  const c = h2(seed, xi, yi + 1);
  const d = h2(seed, xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Ambang Bayer 4×4, 0..15/16. */
export const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)] / 16;

/** Bayer di sekitar nol, untuk dither gradasi. */
export const dither = (x: number, y: number) => bayer(x, y) - 0.47;
