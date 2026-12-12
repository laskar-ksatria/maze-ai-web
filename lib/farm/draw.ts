/**
 * Menggambar Farm AI ke canvas: dunia 384×240 (24×15 tile 16 px) dengan siang-malam,
 * dan strip kecil untuk banner. Yang dibaca AI tampil sebagai teks dan angka (lihat farm-grid).
 */
import {
  RGB,
  SHADE,
  ctx2d,
  drawFence,
  drawTrough,
  drawWell,
  getArt,
  mkc,
  px,
  soilTile,
  type Ch,
  type FarmArt,
} from "@/lib/farm/art";
import { bayer, dither, h2, hsh, rng, vn } from "@/lib/farm/noise";
import {
  COLS,
  DEFAULT_SEED,
  HAYS,
  LAMPS,
  ROWS,
  SCARECROW,
  TREES,
  TROUGHS,
  penAt,
  tileAt,
  type Dir,
  type Tile,
} from "@/lib/farm/layout";
import type { Tool } from "@/lib/farm/api";
import type { FarmStore, Job } from "@/lib/farm/store";

export const WORLD_W = COLS * 16;
export const WORLD_H = ROWS * 16;
export const STRIP_W = 112;
export const STRIP_H = 48;

const ICON: Record<Job, "drop" | "sprout" | "star" | "sack"> = {
  water: "drop",
  sow: "sprout",
  harvest: "star",
  feed: "sack",
};

/* ── latar statis per seed ─────────────────────────────────────────────── */

type Background = { bg: HTMLCanvasElement; fg: HTMLCanvasElement; water: [number, number, boolean][] };
const bgCache = new Map<number, Background>();

const nbOf = (x: number, y: number, pred: (t: Tile) => boolean) => ({
  n: y > 0 && pred(tileAt(x, y - 1)),
  e: x < COLS - 1 && pred(tileAt(x + 1, y)),
  s: y < ROWS - 1 && pred(tileAt(x, y + 1)),
  w: x > 0 && pred(tileAt(x - 1, y)),
});

function grassK(seed: number, x: number, y: number, pen: "chicken" | "cow" | null): Ch {
  const n =
    vn(seed, x / 9, y / 9) * 0.5 +
    vn(seed, x / 4 + 31, y / 4 + 17) * 0.32 +
    vn(seed, x / 1.6 + 7, y / 1.6 + 3) * 0.18 +
    dither(x, y) * 0.14;
  // kandang ayam: tanah gundul di beberapa tempat
  if (pen === "chicken" && vn(seed, x / 5 + 40, y / 5 + 9) > 0.52) return n < 0.42 ? "s" : n < 0.72 ? "l" : "e";
  const t = n + (pen === "cow" ? -0.07 : 0);
  return t < 0.27 ? "g" : t < 0.4 ? "v" : t < 0.75 ? "G" : "h";
}

export function makeTree(treeSeed: number, seed: number) {
  const r = rng(treeSeed);
  const W = 26;
  const H = 31;
  const c = mkc(W, H);
  const x = ctx2d(c);
  const j = () => Math.floor(r() * 3) - 1;
  const blobs: [number, number, number][] = [
    [13 + j(), 12, 9],
    [7 + j(), 15 + j(), 6],
    [19 + j(), 15 + j(), 6],
    [13 + j(), 6 + j(), 6],
    [8, 9 + j(), 5],
    [18, 9 + j(), 5],
  ];
  const inC = (p: number, q: number) => blobs.some(([cx, cy, rr]) => (p - cx) ** 2 + (q - cy) ** 2 <= rr * rr);
  for (let q = 18; q < 30; q++)
    for (let p = 10; p <= 15; p++) px(x, p === 10 || p === 15 || q === 29 ? "k" : p === 11 ? "s" : p === 14 ? "n" : "d", p, q, 1, 1);
  for (const [p, q] of [[9, 28], [9, 29], [16, 28], [16, 29]]) px(x, "k", p, q, 1, 1);
  px(x, "n", 12, 24, 1, 1);
  px(x, "n", 13, 21, 1, 1);
  const off = treeSeed % 97;
  for (let q = 0; q < 24; q++) {
    for (let p = 0; p < W; p++) {
      if (!inC(p, q)) continue;
      if (!inC(p - 1, q) || !inC(p + 1, q) || !inC(p, q - 1) || !inC(p, q + 1)) {
        px(x, "k", p, q, 1, 1);
        continue;
      }
      let best = blobs[0];
      let bv = -1e9;
      for (const B of blobs) {
        const v = B[2] - Math.hypot(p - B[0], q - B[1]);
        if (v > bv) {
          bv = v;
          best = B;
        }
      }
      const nx = (p - best[0]) / best[2];
      const ny = (q - best[1]) / best[2];
      // cahaya dari kiri atas
      const L = -(nx * 0.65 + ny * 0.75) + (vn(seed, p / 2.2 + off, q / 2.2) - 0.5) * 0.7 + dither(p, q) * 0.5 - (q > 18 ? 0.3 : 0);
      px(x, L < -0.55 ? "q" : L < -0.12 ? "g" : L < 0.3 ? "v" : L < 0.62 ? "G" : "h", p, q, 1, 1);
    }
  }
  if (r() < 0.45) {
    for (let n = 0; n < 6; n++) {
      const p = 5 + Math.floor(r() * 15);
      const q = 5 + Math.floor(r() * 12);
      if (inC(p - 1, q) && inC(p + 2, q + 2) && inC(p, q - 1)) {
        px(x, "c", p, q, 1, 1);
        px(x, "r", p + 1, q, 1, 1);
        px(x, "r", p, q + 1, 1, 1);
        px(x, "x", p + 1, q + 1, 1, 1);
      }
    }
  }
  return c;
}

/** Jarak chamfer dua arah, untuk tepi kolam yang membulat. */
function chamfer(D: Float32Array, W: number, H: number) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let v = D[i];
      if (x > 0) v = Math.min(v, D[i - 1] + 1);
      if (y > 0) {
        v = Math.min(v, D[i - W] + 1);
        if (x > 0) v = Math.min(v, D[i - W - 1] + 1.4);
        if (x < W - 1) v = Math.min(v, D[i - W + 1] + 1.4);
      }
      D[i] = v;
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      let v = D[i];
      if (x < W - 1) v = Math.min(v, D[i + 1] + 1);
      if (y < H - 1) {
        v = Math.min(v, D[i + W] + 1);
        if (x < W - 1) v = Math.min(v, D[i + W + 1] + 1.4);
        if (x > 0) v = Math.min(v, D[i + W - 1] + 1.4);
      }
      D[i] = v;
    }
}

function background(seed: number, A: FarmArt): Background {
  const hit = bgCache.get(seed);
  if (hit) return hit;
  const W = WORLD_W;
  const H = WORLD_H;
  const N = W * H;
  const K = new Array<Ch>(N);
  const dIn = new Float32Array(N);
  const dOut = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const w = tileAt((i % W) >> 4, ((i / W) | 0) >> 4) === "water";
    dIn[i] = w ? 1e9 : 0;
    dOut[i] = w ? 0 : 1e9;
  }
  chamfer(dIn, W, H);
  chamfer(dOut, W, H);
  const grassy = (x: number, y: number) => {
    const t = tileAt(x, y);
    return t !== "path" && t !== "water" && t !== "soil" && t !== "door";
  };
  for (let py = 0; py < H; py++) {
    for (let p = 0; p < W; p++) {
      const i = py * W + p;
      const cx = p >> 4;
      const cy = py >> 4;
      const t = tileAt(cx, cy);
      const lx = p & 15;
      const ly = py & 15;
      let k: Ch;
      if (t === "water") {
        const d = dIn[i] + dither(p, py) * 2.2;
        k = d < 1.6 ? (vn(seed, p / 2.5, py / 2.5) > 0.38 ? "i" : "a") : d < 4 ? "a" : d < 11 ? "W" : d < 24 ? "w" : "b";
      } else if (t === "path") {
        // jalan tanah dengan tepi rumput yang tidak rata
        let ed = 99;
        if (grassy(cx, cy - 1)) ed = Math.min(ed, ly);
        if (grassy(cx, cy + 1)) ed = Math.min(ed, 15 - ly);
        if (grassy(cx - 1, cy)) ed = Math.min(ed, lx);
        if (grassy(cx + 1, cy)) ed = Math.min(ed, 15 - lx);
        if (grassy(cx - 1, cy - 1)) ed = Math.min(ed, Math.max(lx, ly));
        if (grassy(cx + 1, cy - 1)) ed = Math.min(ed, Math.max(15 - lx, ly));
        if (grassy(cx - 1, cy + 1)) ed = Math.min(ed, Math.max(lx, 15 - ly));
        if (grassy(cx + 1, cy + 1)) ed = Math.min(ed, Math.max(15 - lx, 15 - ly));
        const lim = 1 + Math.floor(vn(seed, p / 2.2 + 11, py / 2.2 + 5) * 3);
        if (ed < lim - 1) k = grassK(seed, p, py, null);
        else if (ed === lim - 1) k = "g";
        else if (ed === lim) k = "s";
        else {
          const n = vn(seed, p / 5, py / 5) * 0.55 + vn(seed, p / 1.8 + 3, py / 1.8 + 9) * 0.45 + dither(p, py) * 0.12;
          const hh = h2(seed, p * 3 + 1, py * 5 + 2);
          k = n < 0.33 ? "s" : n < 0.73 ? "l" : "e";
          if (hh < 0.018) k = "e";
          else if (hh < 0.03) k = "d";
        }
      } else k = grassK(seed, p, py, penAt(cx, cy));
      if (t !== "water") {
        const d = dOut[i];
        if (d <= 1.2) k = "s";
        else if (d <= 3.4 + dither(p, py)) k = "e";
      }
      K[i] = k;
    }
  }
  const isGrass = (k: Ch) => k === "G" || k === "v" || k === "h" || k === "g";
  // helai rumput
  for (let py = 1; py < H; py++)
    for (let p = 0; p < W; p++) {
      const i = py * W + p;
      const k = K[i];
      if ((k === "G" || k === "v") && isGrass(K[i - W]) && h2(seed, p * 7 + 3, py * 13 + 1) < 0.035) {
        K[i - W] = k === "G" ? "h" : "G";
        K[i] = k === "G" ? "v" : "g";
      }
    }
  const setG = (p: number, q: number, k: Ch) => {
    if (p >= 0 && q >= 0 && p < W && q < H && isGrass(K[q * W + p])) K[q * W + p] = k;
  };
  // bunga dan batu kecil
  for (let cy = 0; cy < ROWS; cy++)
    for (let cx = 0; cx < COLS; cx++) {
      if (tileAt(cx, cy) !== "grass") continue;
      const r = rng((h2(seed, cx * 91 + 7, cy * 57 + 3) * 1e9) | 0);
      const roll = r();
      if (roll < 0.2) {
        const col = (["c", "i", "y", "r", "c"] as Ch[])[Math.floor(r() * 5)];
        const n = 1 + Math.floor(r() * 3);
        for (let j = 0; j < n; j++) {
          const fx = cx * 16 + 3 + Math.floor(r() * 10);
          const fy = cy * 16 + 3 + Math.floor(r() * 9);
          setG(fx, fy + 2, "g");
          for (const [a, b] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) setG(fx + a, fy + b, col);
          setG(fx, fy, col === "y" ? "o" : "y");
        }
      } else if (roll < 0.3) {
        const sx = cx * 16 + 3 + Math.floor(r() * 9);
        const sy = cy * 16 + 4 + Math.floor(r() * 8);
        const stones: [number, number, Ch][] = [
          [1, 0, "M"], [2, 0, "m"], [0, 1, "M"], [1, 1, "m"], [2, 1, "m"], [3, 1, "z"],
          [0, 2, "z"], [1, 2, "z"], [2, 2, "z"], [1, 3, "q"], [2, 3, "q"], [3, 2, "q"],
        ];
        for (const [a, b, k] of stones) setG(sx + a, sy + b, k);
      }
    }
  // daun teratai di air dalam
  const water: [number, number, boolean][] = [];
  for (let cy = 0; cy < ROWS; cy++)
    for (let cx = 0; cx < COLS; cx++) {
      if (tileAt(cx, cy) !== "water") continue;
      const deep = dIn[(cy * 16 + 8) * W + cx * 16 + 8] > 6;
      water.push([cx, cy, deep]);
      const r = rng((h2(seed, cx * 13 + 1, cy * 29 + 5) * 1e9) | 0);
      if (deep && r() < 0.3) {
        const lx0 = cx * 16 + 4 + Math.floor(r() * 7);
        const ly0 = cy * 16 + 4 + Math.floor(r() * 8);
        for (let yy = -2; yy <= 2; yy++)
          for (let xx = -3; xx <= 3; xx++) {
            const q = (xx * xx) / 10 + (yy * yy) / 5;
            if (q > 1.05) continue;
            let k: Ch = q > 0.6 ? (xx + yy > 0 ? "g" : "v") : xx + yy < -1 ? "h" : "G";
            if (xx > 0 && yy === 0) k = K[(ly0 + 3) * W + lx0 + xx];
            K[(ly0 + yy) * W + lx0 + xx] = k;
          }
        if (r() < 0.45) {
          K[(ly0 - 1) * W + lx0 - 1] = "c";
          K[(ly0 - 1) * W + lx0] = "y";
          K[(ly0 - 2) * W + lx0 - 1] = "c";
          K[(ly0 - 1) * W + lx0 - 2] = "c";
        }
      }
    }
  // gumpalan rumput di tepi kolam
  for (let i = W * 4; i < N; i++) {
    const d = dOut[i];
    if (d > 3 && d < 6 && isGrass(K[i]) && isGrass(K[i - 3 * W]) && h2(seed, i * 3 + 7, 11) < 0.04) {
      K[i] = "g";
      K[i - W] = "v";
      K[i - 2 * W] = "G";
      K[i - 3 * W] = "s";
    }
  }

  // objek di lantai: pagar, sumur, gudang, rumah, jerami
  const oc = mkc(W, H);
  const o = ctx2d(oc);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const t = tileAt(x, y);
      if (t === "fence" || t === "trough") drawFence(o, x * 16, y * 16, nbOf(x, y, (v) => v === "fence" || v === "trough"), t === "fence");
      if (t === "well") drawWell(o, x * 16, y * 16);
    }
  o.drawImage(A.barn, 16, 16);
  o.drawImage(A.house, 128, 16);
  for (const [x, y] of HAYS) o.drawImage(A.hay, x * 16, y * 16);

  // objek tinggi di atas robot (pohon, lampu, orang-orangan) + bayangan semuanya
  const fc = mkc(W, H);
  const f = ctx2d(fc);
  const smc = mkc(W, H);
  const sm = ctx2d(smc);
  sm.drawImage(oc, 2, 2);
  sm.fillStyle = "#000";
  for (const [x, y] of TROUGHS) sm.fillRect(x * 16 + 2, y * 16 + 8, 16, 9);
  for (const [x, y] of TREES) {
    f.drawImage(makeTree((h2(seed, x * 5, y * 3) * 1e9) | 0, seed), x * 16 - 5, y * 16 - 15);
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -11; dx <= 11; dx++) if ((dx * dx) / 121 + (dy * dy) / 16 <= 1) sm.fillRect(x * 16 + 11 + dx, y * 16 + 12 + dy, 1, 1);
  }
  const ellipse = (cx: number, cy: number, rx: number, ry: number) => {
    for (let dy = -ry; dy <= ry; dy++)
      for (let dx = -rx; dx <= rx; dx++) if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) sm.fillRect(cx + dx, cy + dy, 1, 1);
  };
  for (const [x, y] of LAMPS) {
    f.drawImage(A.lamp, x * 16, y * 16 - 8);
    ellipse(x * 16 + 10, y * 16 + 14, 6, 2);
  }
  f.drawImage(A.scarecrow, SCARECROW[0] * 16, SCARECROW[1] * 16 - 8);
  ellipse(SCARECROW[0] * 16 + 10, SCARECROW[1] * 16 + 14, 7, 2);
  const md = sm.getImageData(0, 0, W, H).data;
  for (let i = 0; i < N; i++) if (md[i * 4 + 3] > 0) K[i] = SHADE[K[i]];

  const bc = mkc(W, H);
  const bx = ctx2d(bc);
  const img = bx.createImageData(W, H);
  const D = img.data;
  for (let i = 0; i < N; i++) {
    const [r, g, b] = RGB[K[i]] ?? RGB.G;
    D[i * 4] = r;
    D[i * 4 + 1] = g;
    D[i * 4 + 2] = b;
    D[i * 4 + 3] = 255;
  }
  bx.putImageData(img, 0, 0);
  bx.drawImage(oc, 0, 0);
  const out = { bg: bc, fg: fc, water };
  bgCache.set(seed, out);
  return out;
}

/* ── aktor ─────────────────────────────────────────────────────────────── */

function cropKey(type: string, stage: number) {
  return stage === 0 ? "seed" : `${type}${stage}`;
}

function drawCrop(c: CanvasRenderingContext2D, A: FarmArt, key: string, x: number, y: number, clock: number) {
  const s = A.crops[key] ?? A.crops.seed;
  const f = Math.floor(clock / 700 + x * 0.05 + y * 0.03) % 2;
  c.drawImage(s.shadow, x + 1, y - 7);
  c.drawImage(s.img[f], x, y - 8);
}

export function drawRobot(c: CanvasRenderingContext2D, A: FarmArt, x: number, y: number, dir: Dir, moving: boolean, t: number, blink: number) {
  let key: keyof FarmArt["S"];
  if (dir === "down" || dir === "up") {
    const f = moving ? [0, 1, 0, 2][Math.floor(t / 120) % 4] : 0;
    key = `${dir === "down" ? "rD" : "rU"}${f}` as keyof FarmArt["S"];
    if (!moving && dir === "down" && blink % 3000 < 150) key = "rDb";
  } else key = `rS${moving ? Math.floor(t / 120) % 2 : 0}` as keyof FarmArt["S"];
  const bob = moving && Math.floor(t / 120) % 2 ? -1 : 0;
  const X = Math.round(x);
  const Y = Math.round(y);
  c.fillStyle = "rgba(43,31,29,0.28)";
  c.fillRect(X + 3, Y + 14, 10, 2);
  c.fillRect(X + 4, Y + 16, 8, 1);
  c.drawImage(dir === "left" ? A.SF[key] : A.S[key], X, Y - 2 + bob);
}

function drawFish(c: CanvasRenderingContext2D, x: number, y: number, flip: boolean) {
  const d = flip ? -1 : 1;
  const cx = x + 8;
  px(c, "k", cx - 3, y + 7, 6, 4);
  px(c, "o", cx - 2, y + 8, 4, 2);
  px(c, "c", cx - 2, y + 8, 1, 1);
  px(c, "k", cx - 4 * d - (d < 0 ? 0 : 1), y + 7, 2, 4);
  px(c, "o", cx - 4 * d - (d < 0 ? 0 : 1), y + 8, 1, 2);
  px(c, "k", cx + (d > 0 ? 1 : -2), y + 8, 1, 1);
}

/** Efek di sel target selama robot bekerja (p = 0..1). */
function drawFx(c: CanvasRenderingContext2D, A: FarmArt, task: Tool, tx: number, ty: number, rx: number, ry: number, p: number) {
  if (task === "water")
    for (let i = 0; i < 4; i++) {
      const q = (p * 2 + i * 0.25) % 1;
      const Y = ty + 1 + Math.floor(q * 11);
      px(c, "W", tx + 3 + i * 3, Y, 1, 2);
      px(c, "i", tx + 3 + i * 3, Y, 1, 1);
    }
  else if (task === "sow")
    for (let i = 0; i < 3; i++) {
      const q = (p * 1.5 + i * 0.33) % 1;
      px(c, "k", tx + 4 + i * 3, ty + 2 + Math.floor(q * 9), 2, 2);
      px(c, "e", tx + 4 + i * 3, ty + 2 + Math.floor(q * 9), 1, 1);
    }
  else if (task === "feed")
    for (let i = 0; i < 4; i++) {
      const q = (p * 2 + i * 0.25) % 1;
      px(c, "y", tx + 3 + i * 3, ty + Math.floor(q * 10), 1, 1);
    }
  else if (task === "harvest") c.drawImage(A.S.star, tx + 4, ty - 2 - Math.floor(p * 8));
  else if (task === "refill_water") c.drawImage(A.S.drop, rx + 4, ry - 10 - Math.floor(p * 5));
  else if (task === "deposit") c.drawImage(A.S.crate, rx + 4, ry - 10 - Math.floor(p * 5));
}

function waterFx(c: CanvasRenderingContext2D, water: Background["water"], clock: number) {
  for (const [x, y, deep] of water) {
    const h = hsh(x, y);
    const ph = Math.floor(clock / 110 + (h % 97)) % 36;
    if (deep && ph < 12) {
      const X = x * 16 + 2 + ((h >> 3) % 8);
      const Y = y * 16 + 3 + ((h >> 7) % 10);
      const w = ph < 3 ? ph + 1 : ph > 8 ? 12 - ph : 4;
      px(c, "a", X + (ph >> 2), Y, w, 1);
      if (ph > 3 && ph < 9) px(c, "i", X + (ph >> 2) + 1, Y, 1, 1);
    }
    const tw = Math.floor(clock / 150 + ((h >> 5) % 53)) % 40;
    if (tw < 2) px(c, "c", x * 16 + 2 + ((h >> 9) % 12), y * 16 + 2 + ((h >> 11) % 12), 1, 1);
  }
}

/* ── cahaya siang-malam ────────────────────────────────────────────────── */

function lightAt(t: number) {
  let dark = 0;
  let warm = 0;
  let dawn = false;
  if (t < 18000) {
    const k = t / 18000;
    dark = 0.6 * (1 - k);
    warm = 0.1 + 0.3 * (1 - k);
    dawn = true;
  } else if (t < 45000) {
    warm = 0.25 * (1 - (t - 18000) / 27000);
    dawn = true;
  } else if (t >= 150000 && t < 200000) warm = (0.42 * (t - 150000)) / 50000;
  else if (t >= 200000 && t < 210000) {
    const k = (t - 200000) / 10000;
    warm = 0.42 * (1 - k);
    dark = 0.62 * k;
  } else if (t >= 210000) dark = 0.62;
  return { dark, warm, dawn };
}

type Light = { x: number; y: number; r: number; s: number };
type Overlay = { c: HTMLCanvasElement; x: CanvasRenderingContext2D; img: ImageData; u: Uint32Array; lm: Float32Array };
const overlays = new Map<string, Overlay>();

function overlay(key: string, W: number, H: number): Overlay {
  let o = overlays.get(key);
  if (!o) {
    const c = mkc(W, H);
    const x = ctx2d(c);
    const img = x.createImageData(W, H);
    o = { c, x, img, u: new Uint32Array(img.data.buffer), lm: new Float32Array(W * H) };
    overlays.set(key, o);
  }
  return o;
}

// ABGR little-endian: biru gelap hangat untuk malam, kuning lampu untuk sinar
const NIGHT_RGB = (52 << 16) | (26 << 8) | 14;
const GLOW = ((36 << 24) | (74 << 16) | (207 << 8) | 245) >>> 0;

/** Gelap malam dengan dither Bayer; lampu membuat lubang terang yang berpendar. */
function nightOverlay(dark: number, lights: Light[]) {
  const W = WORLD_W;
  const H = WORLD_H;
  const o = overlay("world", W, H);
  const { lm, u } = o;
  lm.fill(0);
  for (const l of lights) {
    const x0 = Math.max(0, Math.floor(l.x - l.r));
    const x1 = Math.min(W - 1, Math.ceil(l.x + l.r));
    const y0 = Math.max(0, Math.floor(l.y - l.r));
    const y1 = Math.min(H - 1, Math.ceil(l.y + l.r));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - l.x, (y - l.y) * 1.15) / l.r;
        if (d < 1) {
          const v = (1 - d) * l.s;
          const i = y * W + x;
          if (v > lm[i]) lm[i] = v;
        }
      }
  }
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const g = Math.min(1, lm[row + x] * 1.7);
      const bb = bayer(x, y);
      const a = Math.floor(dark * (1 - g) * 6 + bb) / 6;
      if (g > 0.55 && a < 0.15) {
        u[row + x] = bb < 0.45 ? GLOW : 0;
        continue;
      }
      u[row + x] = a <= 0 ? 0 : ((Math.round(Math.min(1, a) * 255) << 24) | NIGHT_RGB) >>> 0;
    }
  }
  o.x.putImageData(o.img, 0, 0);
  return o.c;
}

function drawInterior(A: FarmArt, clock: number, night: boolean) {
  const o = overlay("interior", 192, 120);
  const view = overlay("interior-view", 192, 120);
  const c = view.x;
  const F = (k: Ch, X: number, Y: number, w: number, h: number) => px(c, k, X, Y, w, h);
  const breathe = Math.floor(clock / 900) % 2;
  c.drawImage(A.interior, 0, 0);
  F(night ? "b" : "a", 84, 12, 24, 17);
  if (night) {
    ([[87, 15], [100, 14], [93, 22], [104, 25], [89, 26]] as [number, number][]).forEach(([a, b], i) => {
      if ((Math.floor(clock / 400) + i) % 4) F("c", a, b, 1, 1);
    });
    F("y", 97, 16, 5, 5);
    F("b", 99, 15, 4, 4);
  } else {
    F("c", 88, 18, 8, 3);
    F("c", 90, 16, 4, 2);
  }
  F("k", 95, 12, 1, 17);
  F("k", 84, 20, 24, 1);
  // jam dinding
  const a = (clock / 1000) * 0.5;
  F("k", 45, 15, 1, 1);
  F("k", 45 + Math.round(Math.cos(a) * 3), 15 + Math.round(Math.sin(a) * 3), 1, 1);
  F("k", 45 + Math.round(Math.cos(a / 12) * 2), 15 + Math.round(Math.sin(a / 12) * 2), 1, 1);
  // robot tidur, selimut naik-turun
  c.drawImage(A.S.rDb, 0, 0, 16, 11, 28, 50, 16, 11);
  F("k", 22, 62 - breathe, 28, 4 + breathe);
  F("w", 23, 63 - breathe, 26, 3 + breathe);
  F("W", 25, 63 - breathe, 8, 1);
  for (let i = 0; i < 3; i++) {
    const p = (clock / 1500 + i / 3) % 1;
    const X = 46 + Math.round(p * 14 + Math.sin(p * 7) * 2);
    const Y = 48 - Math.round(p * 26);
    const z = p < 0.4 ? 3 : 4;
    F("k", X + 1, Y + 1, z, 3);
    F("c", X, Y, z, 1);
    F("c", X + z - 2, Y + 1, 1, 1);
    F("c", X, Y + 2, z, 1);
  }
  if (night) {
    const { u } = o;
    for (let y = 0; y < 120; y++)
      for (let x = 0; x < 192; x++) {
        const d1 = Math.hypot(x - 72, (y - 46) * 1.2) / 70;
        const d2 = Math.hypot(x - 96, (y - 30) * 1.4) / 30;
        const L = Math.max(0, 1 - d1, (1 - d2) * 0.5);
        const bb = bayer(x, y);
        const al = Math.floor(0.6 * (1 - Math.min(1, L * 1.5)) * 6 + bb) / 6;
        u[y * 192 + x] =
          L > 0.6 && al < 0.15 ? (bb < 0.4 ? GLOW : 0) : al <= 0 ? 0 : ((Math.round(al * 255) << 24) | NIGHT_RGB) >>> 0;
      }
    o.x.putImageData(o.img, 0, 0);
    c.drawImage(o.c, 0, 0);
    F("y", 66, 38, 13, 7);
    F("c", 68, 38, 3, 2);
    F("o", 66, 44, 13, 1);
  }
  return view.c;
}

function drawLight(c: CanvasRenderingContext2D, sim: FarmStore, clock: number, rx: number, ry: number) {
  const L = lightAt(sim.tod());
  const lit = L.dark > 0.15;
  // asap cerobong
  for (let i = 0; i < 5; i++) {
    const p = (clock / 2600 + i / 5) % 1;
    const X = 173 + Math.round(Math.sin(p * 5 + i) * 2 + p * 7);
    const Y = 12 - Math.round(p * 14);
    if (Y < 0) continue;
    c.globalAlpha = 0.75 * (1 - p);
    px(c, p < 0.4 ? "M" : "m", X, Y, p < 0.3 ? 2 : 3, p < 0.3 ? 2 : 3);
    c.globalAlpha = 1;
  }
  if (L.warm > 0.01) {
    const w = L.warm;
    c.globalCompositeOperation = "multiply";
    c.fillStyle = L.dawn
      ? `rgb(255,${Math.round(255 - 70 * w)},${Math.round(255 - 40 * w)})`
      : `rgb(255,${Math.round(255 - 95 * w)},${Math.round(255 - 175 * w)})`;
    c.fillRect(0, 0, WORLD_W, WORLD_H);
    c.globalCompositeOperation = "source-over";
  }
  if (lit) {
    for (const [x, y] of LAMPS) {
      px(c, "y", x * 16 + 6, y * 16 - 5, 4, 5);
      px(c, "c", x * 16 + 7, y * 16 - 4, 2, 2);
      px(c, "k", x * 16 + 7, y * 16 - 5, 1, 5);
    }
    for (const X of [136, 179]) {
      px(c, "y", X, 49, 6, 5);
      px(c, "c", X, 49, 2, 1);
      px(c, "o", X + 2, 49, 1, 5);
      px(c, "o", X, 51, 6, 1);
    }
    px(c, "y", 50, 43, 2, 3);
    px(c, "c", 50, 43, 1, 1);
  }
  const R = sim.robot;
  if (L.dark > 0.02) {
    const lights: Light[] = [];
    if (lit) {
      for (const [x, y] of LAMPS) lights.push({ x: x * 16 + 8, y: y * 16 - 2, r: 40, s: 1 });
      lights.push({ x: 139, y: 58, r: 28, s: 0.9 }, { x: 182, y: 58, r: 28, s: 0.9 }, { x: 51, y: 48, r: 24, s: 0.9 });
    }
    if (!R.inside) lights.push({ x: rx + 8, y: ry + 8, r: 24, s: 0.8 });
    c.drawImage(nightOverlay(L.dark, lights), 0, 0);
    if (L.dark > 0.3) {
      // kunang-kunang
      for (let i = 0; i < 18; i++) {
        const h = hsh(i, 77);
        const X = 16 + (h % 352) + Math.round(Math.sin(clock / 1300 + i) * 10);
        const Y = 24 + ((h >> 9) % 200) + Math.round(Math.cos(clock / 1700 + i * 2) * 8);
        const ph = Math.floor(clock / 160 + i * 7) % 10;
        if (ph < 4) {
          px(c, "h", X, Y, 1, 1);
          if (ph < 2) {
            px(c, "G", X - 1, Y, 1, 1);
            px(c, "G", X + 1, Y, 1, 1);
          }
        }
      }
      // ternak tidur: "z" kecil
      for (const a of sim.critters) {
        if (a.kind === "fish") continue;
        const p = (clock / 900 + a.x * 0.7) % 3;
        if (p < 2) {
          const X = a.x * 16 + 11;
          const Y = a.y * 16 + 1 - Math.floor(p * 2);
          px(c, "c", X, Y, 3, 1);
          px(c, "c", X + 1, Y + 1, 1, 1);
          px(c, "c", X, Y + 2, 3, 1);
        }
      }
    }
  }
  if (R.inside)
    for (let i = 0; i < 3; i++) {
      const p = (clock / 1400 + i / 3) % 1;
      const X = 148 + Math.round(p * 10 + Math.sin(p * 6) * 2);
      const Y = 22 - Math.round(p * 18);
      const z = p < 0.4 ? 3 : 4;
      px(c, "k", X + 1, Y + 1, z, 3);
      px(c, "c", X, Y, z, 1);
      px(c, "c", X + z - 2, Y + 1, 1, 1);
      px(c, "c", X, Y + 2, z, 1);
    }
}

/** Gelembung "…" di atas robot selama model memilih tugas berikutnya. */
function drawThinking(c: CanvasRenderingContext2D, x: number, y: number, clock: number) {
  const X = x + 8;
  const Y = y - 12;
  px(c, "k", X, Y, 16, 10);
  px(c, "c", X + 1, Y + 1, 14, 8);
  px(c, "k", X + 1, Y + 10, 3, 1);
  px(c, "c", X + 1, Y + 9, 2, 1);
  const on = Math.floor(clock / 110) % 4;
  for (let i = 0; i < 3; i++) px(c, i < on ? "k" : "e", X + 3 + i * 4, Y + 4, 2, 2);
}

/* ── dunia ─────────────────────────────────────────────────────────────── */

export function drawWorld(c: CanvasRenderingContext2D, sim: FarmStore, clock: number) {
  const A = getArt();
  const { bg, fg, water } = background(sim.seed, A);
  const R = sim.robot;
  const T = sim.now;
  c.imageSmoothingEnabled = false;
  c.drawImage(bg, 0, 0);
  waterFx(c, water, clock);
  for (const cr of sim.crops) c.drawImage(soilTile(cr.wet, cr.e), cr.x * 16, cr.y * 16);
  for (const f of sim.feeders) if (tileAt(f.x, f.y) === "trough") drawTrough(c, f.x * 16, f.y * 16, f.full);

  const lerp = (a: FarmStore["critters"][number]): [number, number, boolean] => {
    const k = Math.min(1, (T - a.t0) / a.dur);
    return [(a.fx + (a.x - a.fx) * k) * 16, (a.fy + (a.y - a.fy) * k) * 16, k < 1];
  };
  for (const a of sim.critters) {
    if (a.kind !== "fish") continue;
    const [x, y] = lerp(a);
    drawFish(c, x, y + Math.round(Math.sin(clock / 300 + a.next)), a.flip);
  }
  // diurutkan menurut y supaya yang di depan menutupi yang di belakang
  const ents: { y: number; draw: () => void }[] = [];
  for (const a of sim.critters) {
    if (a.kind === "fish") continue;
    const [x, y, moving] = lerp(a);
    const kind = a.kind;
    ents.push({
      y,
      draw: () => {
        const hop = kind === "chicken" && moving ? -1 : 0;
        const peck = kind === "chicken" && !moving && Math.floor((clock + a.next) / 400) % 5 === 0 ? 1 : 0;
        c.fillStyle = "rgba(43,31,29,0.25)";
        c.fillRect(Math.round(x) + 3, Math.round(y) + 14, 10, 2);
        c.drawImage(a.flip ? A.SF[kind] : A.S[kind], Math.round(x), Math.round(y) + hop + peck);
      },
    });
  }
  let rx = R.x * 16;
  let ry = R.y * 16;
  let moving = false;
  if (R.mv) {
    const k = Math.min(1, (T - R.mv.t0) / R.mv.dur);
    rx = (R.mv.from[0] + (R.mv.to[0] - R.mv.from[0]) * k) * 16;
    ry = (R.mv.from[1] + (R.mv.to[1] - R.mv.from[1]) * k) * 16;
    moving = true;
  }
  if (R.mode === "walk" && R.path.length) moving = true;
  for (const cr of sim.crops) {
    const type = cr.type;
    if (type) ents.push({ y: cr.y * 16 - 0.5, draw: () => drawCrop(c, A, cropKey(type, cr.stage), cr.x * 16, cr.y * 16, clock) });
  }
  if (sim.ready && !R.inside) ents.push({ y: ry, draw: () => drawRobot(c, A, rx, ry, R.dir, moving, T, clock) });
  ents.sort((a, b) => a.y - b.y).forEach((e) => e.draw());
  c.drawImage(fg, 0, 0);
  drawLight(c, sim, clock, rx, ry);

  // ternak lapar: ikon karung melayang di tempat pakan
  for (const f of sim.feeders) {
    if (f.full) continue;
    const bob = Math.floor((clock / 250 + f.x + f.y) % 4) < 2 ? 0 : -1;
    c.drawImage(A.S.sack, f.x * 16 + 4, f.y * 16 - 6 + bob);
  }

  const g = R.goal;
  if (g) {
    for (const [x, y] of R.path) {
      px(c, "k", x * 16 + 6, y * 16 + 7, 4, 3);
      px(c, "c", x * 16 + 7, y * 16 + 7, 2, 2);
    }
    // sudut penanda target berkedip
    const on = Math.floor(clock / 300) % 2 ? 0 : 1;
    const X = g.x * 16 - on;
    const Y = g.y * 16 - on;
    const s = 16 + on * 2;
    for (const [a, b] of [[X, Y], [X + s - 4, Y], [X, Y + s - 4], [X + s - 4, Y + s - 4]]) px(c, "k", a, b, 4, 4);
    for (const [a, b] of [[X, Y], [X + s - 3, Y], [X, Y + s - 3], [X + s - 3, Y + s - 3]]) px(c, "y", a, b, 3, 3);
  }
  if (g && R.act && R.act.t0 !== null)
    drawFx(c, A, R.act.tool, g.x * 16, g.y * 16, rx, ry, Math.min(1, (T - R.act.t0) / R.act.dur));
  if (sim.ready && R.mode === "think" && !R.inside && !moving && !R.act) drawThinking(c, Math.round(rx), Math.round(ry), clock);

  // robot tidur: jendela ke dalam rumah, dengan jejak titik dari pintu
  if (R.inside) {
    const night = sim.phase() === "night" || sim.tod() >= 200_000;
    const room = drawInterior(A, clock, night);
    const X = 186;
    const Y = 8;
    for (let i = 0; i < 12; i++) {
      const dx = Math.round(186 - i * 2.6);
      const dy = Math.round(122 - i * 5);
      px(c, "k", dx, dy + 1, 2, 2);
      px(c, "c", dx, dy, 2, 2);
    }
    px(c, "k", X - 3, Y - 3, 198, 126);
    px(c, "e", X - 2, Y - 2, 196, 124);
    px(c, "k", X - 1, Y - 1, 194, 122);
    c.drawImage(room, X, Y);
  }
}

/* ── strip banner: jalan → siram → jalan → siram ──────────────────────── */

const STRIP_CYCLE = 7600;

export function drawStrip(c: CanvasRenderingContext2D, clock: number) {
  const A = getArt();
  const { bg } = background(DEFAULT_SEED, A);
  const t = clock % STRIP_CYCLE;
  c.imageSmoothingEnabled = false;
  // rumput di atas, bedeng di tengah, jalan di bawah: dipotong dari latar kebun
  c.drawImage(bg, 208, 48, 112, 16, 0, 0, 112, 16);
  c.drawImage(bg, 208, 48, 16, 16, 0, 16, 16, 16);
  c.drawImage(bg, 224, 48, 16, 16, 96, 16, 16, 16);
  c.drawImage(bg, 208, 64, 112, 16, 0, 32, 112, 16);
  let x = 0;
  let dir: Dir = "right";
  let act: { i: number; p: number } | null = null;
  let wetUp = 0;
  let moving = false;
  let tt = t;
  let done = true;
  for (let i = 1; i <= 5; i++) {
    if (tt < 420) {
      x = i - 1 + tt / 420;
      moving = true;
      done = false;
      break;
    }
    tt -= 420;
    if (tt < 800) {
      x = i;
      dir = "up";
      act = { i, p: tt / 800 };
      wetUp = i - 1;
      done = false;
      break;
    }
    tt -= 800;
    wetUp = i;
  }
  if (done) {
    if (tt < 420) {
      x = 5 + tt / 420;
      moving = true;
    } else {
      x = 6;
      dir = "down";
    }
  }
  for (let i = 1; i <= 5; i++) {
    c.drawImage(soilTile(i <= wetUp, { n: true, s: true, w: i === 1, e: i === 5 }), i * 16, 16);
    drawCrop(c, A, i <= wetUp ? "wheat3" : "wheat2", i * 16, 16, clock);
  }
  drawRobot(c, A, x * 16, 32, dir, moving, clock, clock);
  if (act) drawFx(c, A, "water", act.i * 16, 16, x * 16, 32, act.p);
}

/** Ikon 8×8 untuk antrian kebutuhan. */
export function drawJobIcon(c: CanvasRenderingContext2D, job: Job) {
  const A = getArt();
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, 8, 8);
  c.drawImage(A.S[ICON[job]], 0, 0);
}
