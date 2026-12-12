/**
 * Pixel art Farm AI, digambar dari kode (tanpa PNG): palet 24 warna siang, sprite dari
 * baris karakter, tanaman dan dekorasi prosedural. Hanya dipakai di browser (canvas).
 */
import { dither, h2, rng, vn } from "@/lib/farm/noise";
import type { Edges } from "@/lib/farm/layout";

// Canvas tidak bisa memakai token Tailwind, jadi palet kebun didefinisikan di sini.
export const P = {
  k: "#2b1f1d", // outline
  n: "#3d2a1f",
  d: "#5b3b2a",
  s: "#8b5a3a",
  l: "#b9844f",
  e: "#dcb27a",
  q: "#2c5a34",
  g: "#3e7b3c",
  v: "#559a40",
  G: "#6cae47", // rumput
  h: "#b5dc68",
  b: "#1f4f86",
  w: "#2d6ea6", // air, blueprint
  W: "#58b4e6",
  a: "#8fd0f2",
  i: "#c7ecff",
  x: "#8f2f2f",
  r: "#c8433a",
  o: "#f08a3c",
  y: "#f5cf4a", // caping, jagung, pakan
  c: "#fff4d6",
  z: "#5e5a6b",
  m: "#8e8a99",
  M: "#d0cbd6", // badan robot
} as const;
export type Ch = keyof typeof P;

export const RGB = Object.fromEntries(
  Object.entries(P).map(([k, hex]) => [
    k,
    [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)],
  ]),
) as Record<Ch, [number, number, number]>;

/** Satu tingkat lebih gelap, untuk bayangan. */
export const SHADE: Record<Ch, Ch> = {
  G: "v", v: "g", g: "q", q: "q", h: "G", l: "s", e: "l", s: "d", d: "n", n: "n", a: "W", W: "w",
  w: "b", b: "b", i: "a", c: "e", y: "o", o: "s", r: "x", m: "z", M: "m", z: "k", k: "k", x: "k",
};

/** Seed tetap untuk aset (tekstur tanah, rumah, interior), supaya tidak berubah antar-kebun. */
const ART_SEED = 3;

export function mkc(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function ctx2d(c: HTMLCanvasElement) {
  const x = c.getContext("2d");
  if (!x) throw new Error("Canvas 2D is not available");
  x.imageSmoothingEnabled = false;
  return x;
}

export function px(c: CanvasRenderingContext2D, k: Ch, x: number, y: number, w: number, h: number) {
  c.fillStyle = P[k];
  c.fillRect(x, y, w, h);
}

/* ── sprite dari baris karakter ────────────────────────────────────────── */

const blank = (n: number) => Array<string>(n).fill("");
const HAT = ["", ".......kk.......", ".....kkyykk.....", "...kkyyyyyykk...", ".kkyyyyyyyyyykk.", "kyyllllllllllyyk", ".kkkkkkkkkkkkkk."];
const BODY_DOWN = ["..kMkkkkkkkkMk..", "..kMkWikkWikMk..", "..kMkWWkkWWkMk..", "..kMMkkkkkkMMk..", "...kkMMMMMMkk...", "..kmkMMwwMMkmk..", "..kmkMMMMMMkmk.."];
const BODY_BLINK = ["..kMkkkkkkkkMk..", "..kMkkkkkkkkMk..", "..kMkWWkkWWkMk..", "..kMMkkkkkkMMk..", "...kkMMMMMMkk...", "..kmkMMwwMMkmk..", "..kmkMMMMMMkmk.."];
const BODY_UP = ["..kMMMMMMMMMMk..", "..kMMMMMMMMMMk..", "..kmMMMMMMMMmk..", "..kmmMMMMMMmmk..", "...kkwwwwwwkk...", "..kmkwWiWWwkmk..", "..kmkwwwwwwkmk.."];
const BODY_SIDE = ["...kMMMkkkkkk...", "...kMMMkkkWik...", "...kMMMkkkWWk...", "...kmMMMkkkkk...", "..kwwkMMMMMk....", "..kwWwkMMMMmk...", "..kwwwkMMMMk...."];
const LEGS0 = ["...kkmkkkkmkk...", "...kmmk..kmmk..."];
const LEGS1 = ["...kkmkkkkmkk...", "...kmmk...kk...."];
const LEGS2 = ["...kkmkkkkmkk...", "....kk...kmmk..."];
const SIDE0 = ["...kkkmkkmk.....", "....kmmkkmmk...."];
const SIDE1 = ["...kkmkkkmk.....", "..kmmk...kmmk..."];

const SPRITES = {
  rD0: [...HAT, ...BODY_DOWN, ...LEGS0],
  rD1: [...HAT, ...BODY_DOWN, ...LEGS1],
  rD2: [...HAT, ...BODY_DOWN, ...LEGS2],
  rDb: [...HAT, ...BODY_BLINK, ...LEGS0],
  rU0: [...HAT, ...BODY_UP, ...LEGS0],
  rU1: [...HAT, ...BODY_UP, ...LEGS1],
  rU2: [...HAT, ...BODY_UP, ...LEGS2],
  rS0: [...HAT, ...BODY_SIDE, ...SIDE0],
  rS1: [...HAT, ...BODY_SIDE, ...SIDE1],
  seed: [...blank(8), ".......kk.......", "......kcyk......", ".....kllllk.....", ".....kkkkkk....."],
  chicken: [...blank(7), "..........krk...", ".........kcckk..", ".........kckyk..", "..kk.....kcck...", "..kckkkkkccck...", "..kcccccccmck...", "...kcccccmmck...", "....kkccccckk...", "......y..y......"],
  cow: [...blank(5), "...........k..k.", "..........kmkmk.", ".kkkkkkkkkkcccck", "kcckkcccckcckcck", "kckkkccccckccook", "kcccckkccckkoook", "kccccckkcccck...", ".kcccccccccck...", "..kck.....kck...", "..kmk.....kmk...", "..kkk.....kkk..."],
  drop: ["...kk...", "..kWWk..", ".kWiWWk.", ".kWiWWk.", "kWWWWWWk", "kWWWWWwk", ".kWWWwk.", "..kkkk.."],
  sack: ["..k..k..", "...kk...", "..kllk..", ".kllllk.", "kllllllk", "klylyllk", "kllllllk", ".kkkkkk."],
  star: ["...kk...", "..kyyk..", ".kyccyk.", "kyccccyk", "kyyccyyk", ".kyyyyk.", "..kyyk..", "...kk..."],
  sprout: [".kk..kk.", "khGkkGhk", ".kGkkGk.", "..kggk..", "...kk...", "..kssk..", ".kssssk.", "kkkkkkkk"],
  crate: ["kkkkkkkk", "kllllllk", "kldlldlk", "kllllllk", "kddddddk", "kllllllk", "kldlldlk", "kkkkkkkk"],
} satisfies Record<string, string[]>;
export type SpriteKey = keyof typeof SPRITES;

const ICONS = new Set<SpriteKey>(["drop", "sack", "star", "sprout", "crate"]);

function fromRows(rows: string[], w: number, h: number) {
  const c = mkc(w, h);
  const x = ctx2d(c);
  rows.forEach((r, j) =>
    [...r.padEnd(w, ".").slice(0, w)].forEach((ch, i) => {
      if (ch !== "." && ch in P) px(x, ch as Ch, i, j, 1, 1);
    }),
  );
  return c;
}

function flip(src: HTMLCanvasElement) {
  const c = mkc(src.width, src.height);
  const x = ctx2d(c);
  x.translate(src.width, 0);
  x.scale(-1, 1);
  x.drawImage(src, 0, 0);
  return c;
}

/* ── tanaman: 16×24, dua frame goyang + bayangan ───────────────────────── */

export type CropArt = { img: [HTMLCanvasElement, HTMLCanvasElement]; shadow: HTMLCanvasElement };

function buildCrops(seedSprite: HTMLCanvasElement): Record<string, CropArt> {
  const W = 16;
  const H = 24;
  type G = (Ch | null)[] & { put: (X: number, Y: number, k: Ch) => void };
  const grid = (): G => {
    const g = Array<Ch | null>(W * H).fill(null) as G;
    g.put = (X, Y, k) => {
      X = Math.round(X);
      Y = Math.round(Y);
      if (X >= 0 && Y >= 0 && X < W && Y < H) g[Y * W + X] = k;
    };
    return g;
  };
  // garis luar otomatis di sekeliling piksel berwarna
  const toCanvas = (g: G, outline: Ch) => {
    const c = mkc(W, H);
    const x = ctx2d(c);
    const at = (X: number, Y: number) => (X >= 0 && Y >= 0 && X < W && Y < H ? g[Y * W + X] : null);
    for (let Y = 0; Y < H; Y++) {
      for (let X = 0; X < W; X++) {
        let k = g[Y * W + X];
        if (!k && (at(X - 1, Y) || at(X + 1, Y) || at(X, Y - 1) || at(X, Y + 1))) k = outline;
        if (k) px(x, k, X, Y, 1, 1);
      }
    }
    return c;
  };
  const silhouette = (img: HTMLCanvasElement) => {
    const c = mkc(W, H);
    const x = ctx2d(c);
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = P.n;
    x.fillRect(0, 0, W, H);
    return c;
  };

  const corn = (st: number, sw: number) => {
    const g = grid();
    const top = [0, 18, 10, 3][st];
    const base = 22;
    const sx = (y: number) => 7 + Math.round(sw * Math.max(0, (base - y) / (base - top)) * 1.4);
    for (let y = top; y <= base; y++) {
      g.put(sx(y), y, "G");
      g.put(sx(y) + 1, y, "g");
    }
    const leaf = (y0: number, dir: number, len: number, droop: number) => {
      for (let i = 1; i <= len; i++) {
        const t = i / len;
        const X = sx(y0) + (dir > 0 ? 1 : 0) + dir * i;
        const Y = y0 - Math.round(Math.sin(t * Math.PI * 0.9) * len * 0.3) + Math.round(t * t * droop);
        g.put(X, Y, t < 0.7 ? "G" : "v");
        if (t < 0.6) g.put(X, Y - 1, "h");
        if (i < 3) g.put(X, Y + 1, "g");
      }
    };
    if (st === 1) {
      leaf(21, -1, 3, 1);
      leaf(20, 1, 3, 1);
    }
    if (st === 2) {
      leaf(20, -1, 5, 2);
      leaf(18, 1, 5, 2);
      leaf(15, -1, 4, 1);
      leaf(12, 1, 3, 1);
    }
    if (st === 3) {
      leaf(20, -1, 6, 3);
      leaf(18, 1, 6, 3);
      leaf(14, -1, 6, 3);
      leaf(10, 1, 5, 2);
      leaf(7, -1, 4, 2);
      const tx = sx(3);
      for (const [a, b, k] of [[0, 2, "e"], [1, 2, "e"], [0, 1, "l"], [-1, 1, "e"], [2, 1, "e"], [-2, 0, "l"], [3, 0, "l"], [1, 0, "e"]] as [number, number, Ch][])
        g.put(tx + a, b, k);
      const cx = sx(13) + 2;
      for (let y = 11; y <= 17; y++) {
        const cob = y >= 12 && y <= 15;
        g.put(cx, y, "v");
        g.put(cx + 1, y, cob ? "y" : "v");
        g.put(cx + 2, y, cob ? (y % 2 ? "o" : "y") : "g");
      }
      g.put(cx + 1, 12, "c");
      g.put(cx + 1, 10, "o");
      g.put(cx + 2, 9, "o");
      g.put(cx + 2, 10, "s");
    }
    return g;
  };

  const wheat = (st: number, sw: number) => {
    const g = grid();
    const r = rng(st * 31 + 7);
    const gold = st === 3;
    const stem: [Ch, Ch] = gold ? ["e", "l"] : ["G", "v"];
    const earA: Ch = gold ? "y" : "h";
    const earB: Ch = gold ? "o" : "G";
    const n = st === 1 ? 4 : 8;
    const tall = st === 1 ? 5 : st === 2 ? 11 : 14;
    for (let i = 0; i < n; i++) {
      const bx = 2 + Math.round(i * (11 / (n - 1)));
      const h = tall - Math.floor(r() * 3);
      const lean = (r() - 0.5) * 2;
      let tx = bx;
      let ty = 22 - h;
      for (let j = 0; j <= h; j++) {
        const y = 22 - j;
        const f = j / h;
        const X = bx + Math.round((lean + sw * 1.2) * f * f * 1.5 + (gold ? f * f * 1.2 : 0));
        g.put(X, y, stem[j % 3 === 0 ? 1 : 0]);
        tx = X;
        ty = y;
      }
      if (st >= 2) {
        for (let e = 0; e < 4; e++) {
          g.put(tx, ty - e, e % 2 ? earA : earB);
          g.put(tx + 1, ty - e, e === 1 && gold ? "c" : earA);
        }
        if (gold) {
          g.put(tx - 1, ty - 4, "e");
          g.put(tx + 2, ty - 5, "e");
          g.put(tx, ty - 5, "e");
        }
      } else g.put(tx, ty - 1, "h");
    }
    return g;
  };

  const out: Record<string, CropArt> = {};
  const entry = (fn: (sw: number) => G, outline: Ch): CropArt => {
    const img: [HTMLCanvasElement, HTMLCanvasElement] = [toCanvas(fn(0), outline), toCanvas(fn(1), outline)];
    return { img, shadow: silhouette(img[0]) };
  };
  const sd = mkc(W, H);
  ctx2d(sd).drawImage(seedSprite, 0, 8);
  out.seed = { img: [sd, sd], shadow: silhouette(sd) };
  for (const st of [1, 2, 3]) {
    out[`corn${st}`] = entry((sw) => corn(st, sw), "k");
    out[`wheat${st}`] = entry((sw) => wheat(st, sw), st === 3 ? "s" : "q");
  }
  return out;
}

/* ── bangunan dan dekorasi ─────────────────────────────────────────────── */

function buildBarn() {
  const b = mkc(64, 48);
  const x = ctx2d(b);
  const F = (k: Ch, X: number, Y: number, W: number, H: number) => px(x, k, X, Y, W, H);
  const br = rng(77);
  F("k", 4, 19, 56, 27);
  F("r", 5, 20, 54, 25);
  for (let i = 9; i < 58; i += 5) F("x", i, 21, 1, 23);
  for (let n = 0; n < 80; n++) F("x", 5 + Math.floor(br() * 54), 23 + Math.floor(br() * 21), 1, 1);
  for (let j = 0; j < 20; j++) {
    const hw = 3 + Math.floor(j * 1.55);
    const L = Math.max(0, 32 - hw);
    const R = Math.min(63, 31 + hw);
    for (let p = L; p <= R; p++) {
      const left = p < 32;
      const row = Math.floor(j / 3);
      const gy = j % 3;
      const seam = (p + (row % 2) * 3) % 6 === 0;
      let k: Ch = left ? "s" : "d";
      if (gy === 2) k = left ? "d" : "n";
      else if (seam) k = left ? "d" : "n";
      else if (gy === 0 && left) k = "l";
      if (p === L || p === R || j === 0) k = "k";
      F(k, p, j, 1, 1);
    }
  }
  F("k", 28, 8, 8, 7);
  F("c", 29, 9, 6, 5);
  F("n", 30, 10, 4, 3);
  F("y", 30, 12, 4, 1);
  F("o", 32, 12, 1, 1);
  F("k", 0, 19, 64, 2);
  F("l", 1, 19, 62, 1);
  F("x", 5, 21, 54, 2);
  F("c", 5, 23, 2, 21);
  F("e", 6, 23, 1, 21);
  F("c", 57, 23, 2, 21);
  F("e", 58, 23, 1, 21);
  F("k", 17, 28, 15, 16);
  F("c", 18, 29, 13, 15);
  F("d", 19, 30, 11, 14);
  for (const i of [22, 25, 28]) F("n", i, 30, 1, 14);
  F("s", 19, 30, 1, 14);
  for (let t = 0; t < 14; t++) {
    const dx = Math.round((t * 10) / 13);
    F("c", 19 + dx, 30 + t, 1, 1);
    F("c", 29 - dx, 30 + t, 1, 1);
  }
  F("c", 18, 36, 13, 1);
  F("k", 39, 25, 13, 11);
  F("c", 40, 26, 11, 9);
  F("w", 41, 27, 9, 7);
  F("a", 41, 27, 4, 1);
  F("a", 41, 28, 2, 1);
  F("i", 41, 27, 1, 1);
  F("c", 45, 27, 1, 7);
  F("c", 41, 30, 9, 1);
  F("e", 40, 34, 11, 1);
  F("k", 3, 44, 58, 4);
  F("M", 4, 45, 56, 1);
  F("m", 4, 46, 56, 1);
  for (let i = 8; i < 60; i += 7) F("z", i, 45, 1, 2);
  // lampu dinding gudang
  F("k", 34, 24, 2, 1);
  F("k", 33, 25, 4, 6);
  F("z", 34, 25, 2, 1);
  F("c", 34, 27, 2, 3);
  F("m", 34, 30, 2, 1);
  return b;
}

function buildHouse() {
  const h = mkc(64, 48);
  const x = ctx2d(h);
  const F = (k: Ch, X: number, Y: number, W: number, H: number) => px(x, k, X, Y, W, H);
  for (let j = 0; j < 22; j++) {
    const y = 5 + j;
    const L = 12 - Math.round((j * 12) / 21);
    const R = 51 + Math.round((j * 12) / 21);
    const off = (Math.floor(j / 3) % 2) * 3;
    for (let X = L; X <= R; X++) {
      let k: Ch;
      if (X === L || X === R || j === 0) k = "k";
      else if (j % 3 === 2 || (X + off) % 6 === 0) k = "b";
      else k = X < 32 && j % 3 === 0 ? "W" : "w";
      F(k, X, y, 1, 1);
    }
  }
  F("a", 13, 6, 38, 1);
  F("k", 41, 0, 10, 12);
  F("s", 42, 2, 8, 9);
  F("d", 42, 5, 8, 1);
  F("d", 42, 8, 8, 1);
  F("d", 45, 2, 1, 3);
  F("d", 47, 6, 1, 2);
  F("l", 42, 2, 8, 1);
  F("m", 42, 1, 8, 1);
  F("k", 2, 26, 60, 21);
  F("c", 3, 28, 58, 18);
  F("e", 3, 43, 58, 3);
  for (let i = 3; i < 61; i++) if (h2(ART_SEED, i, 9) < 0.15) F("e", i, 30 + Math.floor(h2(ART_SEED, i, 3) * 12), 1, 1);
  for (const i of [3, 17, 31, 46, 60]) F("d", i, 28, 1, 15);
  F("d", 3, 28, 58, 1);
  F("k", 0, 26, 64, 2);
  F("b", 1, 26, 62, 1);
  for (const wx of [6, 49]) {
    F("k", wx, 31, 10, 9);
    F("d", wx + 1, 32, 8, 7);
    F("b", wx + 2, 33, 6, 5);
    F("a", wx + 2, 33, 2, 1);
    F("a", wx + 2, 34, 1, 1);
    F("d", wx + 4, 33, 1, 5);
    F("d", wx + 2, 35, 6, 1);
    F("k", wx - 1, 40, 12, 3);
    F("s", wx, 41, 10, 1);
    (["r", "y", "c", "r", "y"] as Ch[]).forEach((k, n) => F(k, wx + 1 + n * 2, 39, 1, 1));
    F("G", wx + 1, 40, 8, 1);
  }
  F("k", 19, 30, 10, 17);
  F("d", 20, 31, 8, 15);
  F("s", 20, 31, 1, 15);
  for (const i of [23, 26]) F("n", i, 31, 1, 15);
  F("l", 20, 31, 8, 1);
  F("y", 26, 38, 1, 1);
  F("k", 21, 33, 6, 3);
  F("a", 22, 34, 4, 1);
  F("k", 2, 46, 60, 2);
  F("m", 3, 46, 58, 1);
  F("M", 17, 46, 14, 2);
  F("k", 16, 47, 16, 1);
  return h;
}

function buildHay() {
  const c = mkc(16, 16);
  const x = ctx2d(c);
  for (let py = 0; py < 16; py++) {
    for (let pxl = 0; pxl < 16; pxl++) {
      const q = ((pxl - 7.5) / 7.5) ** 2 + ((py - 9) / 6.5) ** 2;
      if (q > 1) continue;
      let k: Ch;
      if (q > 0.8) k = "k";
      else {
        const lt = (-(pxl - 7.5) / 7.5) * 0.5 - ((py - 9) / 6.5) * 0.7 + dither(pxl, py) * 0.4;
        k = lt > 0.45 ? "c" : lt > 0.05 ? "y" : lt > -0.35 ? "o" : "l";
        if ((pxl * 3 + py * 5) % 7 === 0 && k !== "c") k = "e";
      }
      px(x, k, pxl, py, 1, 1);
    }
  }
  px(x, "d", 2, 11, 12, 1);
  px(x, "s", 2, 10, 12, 1);
  return c;
}

function buildLamp() {
  const c = mkc(16, 24);
  const x = ctx2d(c);
  const F = (k: Ch, X: number, Y: number, W: number, H: number) => px(x, k, X, Y, W, H);
  F("k", 6, 9, 4, 13);
  F("d", 7, 10, 2, 12);
  F("s", 7, 10, 1, 12);
  F("k", 4, 21, 8, 3);
  F("m", 5, 22, 6, 1);
  F("k", 5, 2, 6, 8);
  F("k", 4, 1, 8, 2);
  F("z", 5, 1, 6, 1);
  F("k", 7, 0, 2, 1);
  F("a", 6, 3, 4, 5);
  F("i", 6, 3, 1, 2);
  F("k", 7, 3, 1, 5);
  F("z", 5, 8, 6, 1);
  return c;
}

function buildScarecrow() {
  const c = mkc(16, 24);
  const x = ctx2d(c);
  const F = (k: Ch, X: number, Y: number, W: number, H: number) => px(x, k, X, Y, W, H);
  F("k", 7, 9, 2, 15);
  F("s", 7, 10, 1, 13);
  F("k", 0, 10, 16, 3);
  F("d", 1, 11, 14, 1);
  F("k", 3, 9, 10, 8);
  F("r", 4, 10, 8, 6);
  F("x", 4, 14, 8, 2);
  F("y", 9, 11, 2, 2);
  F("k", 7, 10, 1, 6);
  F("y", 0, 11, 2, 2);
  F("y", 14, 11, 2, 2);
  F("o", 0, 12, 1, 1);
  F("o", 15, 12, 1, 1);
  F("k", 5, 3, 6, 6);
  F("e", 6, 4, 4, 4);
  F("l", 6, 7, 4, 1);
  F("k", 7, 5, 1, 1);
  F("k", 9, 5, 1, 1);
  F("d", 7, 7, 2, 1);
  F("k", 2, 3, 12, 2);
  F("l", 3, 3, 10, 1);
  F("k", 5, 0, 6, 3);
  F("e", 6, 1, 4, 2);
  F("r", 6, 2, 4, 1);
  return c;
}

/** Interior rumah (192×120), tampil di jendela saat robot tidur. */
function buildInterior() {
  const c = mkc(192, 120);
  const x = ctx2d(c);
  const F = (k: Ch, X: number, Y: number, W: number, H: number) => px(x, k, X, Y, W, H);
  F("e", 0, 0, 192, 40);
  for (let i = 0; i < 192; i += 8) F("l", i, 4, 1, 32);
  F("d", 0, 0, 192, 4);
  F("n", 0, 3, 192, 1);
  F("d", 0, 36, 192, 4);
  F("s", 0, 36, 192, 1);
  for (let py = 40; py < 120; py++) {
    for (let p = 0; p < 192; p++) {
      const row = Math.floor((py - 40) / 6);
      const ox = p + (row % 3) * 11;
      const h = h2(ART_SEED, row * 7 + 3, Math.floor(ox / 32) * 5 + 1);
      F((py - 40) % 6 === 0 || ox % 32 === 0 ? "d" : h < 0.4 ? "s" : "l", p, py, 1, 1);
    }
  }
  F("k", 0, 40, 192, 1);
  for (let py = 64; py < 101; py++) {
    for (let p = 64; p < 137; p++) {
      const q = ((p - 100) / 36) ** 2 + ((py - 82) / 18) ** 2;
      if (q > 1) continue;
      F(q > 0.86 ? "x" : q > 0.7 ? "y" : (Math.abs(p - 100) / 2 + Math.abs(py - 82)) % 8 < 1.2 ? "y" : "r", p, py, 1, 1);
    }
  }
  F("k", 72, 5, 48, 1);
  F("k", 79, 7, 34, 27);
  F("s", 80, 8, 32, 25);
  F("k", 83, 11, 26, 19);
  F("d", 77, 32, 38, 3);
  F("s", 77, 32, 38, 1);
  for (const [a, b] of [[73, 81], [111, 119]]) {
    F("k", a - 1, 5, b - a + 2, 30);
    F("r", a, 6, b - a, 28);
    F("x", a + 2, 6, 1, 28);
    F("x", a + 5, 6, 1, 28);
    F("o", a, 6, b - a, 1);
  }
  F("k", 39, 9, 12, 12);
  F("c", 40, 10, 10, 10);
  F("M", 40, 18, 10, 2);
  F("d", 44, 20, 2, 6);
  F("y", 44, 24, 2, 2);
  F("k", 138, 13, 40, 4);
  F("d", 139, 14, 38, 2);
  for (const [k, X] of [["w", 140], ["r", 144], ["G", 148], ["y", 151], ["w", 155]] as [Ch, number][]) {
    F("k", X, 5, 4, 8);
    F(k, X + 1, 6, 2, 7);
    F("c", X + 1, 7, 2, 1);
  }
  F("k", 164, 6, 8, 7);
  F("s", 165, 9, 6, 4);
  F("G", 165, 6, 6, 3);
  F("h", 166, 6, 2, 1);
  F("k", 10, 42, 52, 58);
  F("d", 11, 43, 50, 8);
  F("s", 11, 43, 50, 1);
  for (const i of [20, 30, 40, 50]) F("n", i, 44, 1, 6);
  F("c", 13, 51, 46, 44);
  F("k", 19, 52, 34, 11);
  F("c", 20, 53, 32, 9);
  F("M", 20, 60, 32, 2);
  F("k", 11, 65, 50, 32);
  for (let py = 66; py < 96; py++)
    for (let p = 12; p < 60; p++) F((((p - 12) >> 3) + ((py - 66) >> 3)) & 1 ? "W" : "w", p, py, 1, 1);
  F("a", 12, 66, 48, 1);
  F("b", 12, 94, 48, 2);
  F("k", 10, 96, 52, 5);
  F("d", 11, 97, 50, 3);
  F("k", 64, 52, 17, 21);
  F("d", 65, 53, 15, 19);
  F("s", 65, 53, 15, 1);
  F("n", 66, 61, 13, 1);
  F("y", 72, 65, 2, 1);
  F("k", 69, 45, 7, 8);
  F("m", 70, 46, 5, 6);
  F("k", 65, 37, 15, 9);
  F("y", 66, 38, 13, 7);
  F("o", 66, 44, 13, 1);
  F("c", 68, 38, 3, 2);
  F("k", 133, 64, 40, 24);
  F("d", 134, 65, 38, 15);
  F("l", 134, 65, 38, 2);
  F("s", 134, 80, 38, 2);
  F("k", 136, 82, 3, 8);
  F("k", 167, 82, 3, 8);
  F("k", 159, 60, 6, 6);
  F("c", 160, 61, 4, 4);
  F("n", 161, 62, 2, 1);
  F("k", 148, 88, 14, 14);
  F("l", 149, 89, 12, 6);
  F("s", 149, 95, 12, 2);
  F("k", 149, 100, 2, 4);
  F("k", 159, 100, 2, 4);
  F("k", 176, 96, 14, 16);
  F("s", 177, 101, 12, 10);
  F("l", 177, 101, 12, 1);
  for (let py = 84; py < 102; py++) {
    for (let p = 174; p < 192; p++) {
      const q = ((p - 183) / 8) ** 2 + ((py - 92) / 8) ** 2;
      if (q < 1 && py < 101) F(q > 0.8 ? "k" : vn(ART_SEED, p / 2, py / 2) > 0.5 ? "G" : "g", p, py, 1, 1);
    }
  }
  F("k", 86, 111, 28, 9);
  F("d", 87, 112, 26, 8);
  F("s", 87, 112, 26, 1);
  F("y", 90, 104, 20, 6);
  F("o", 90, 109, 20, 1);
  return c;
}

/* ── tile yang digambar langsung ke kanvas tujuan ─────────────────────── */

const soilCache = new Map<number, HTMLCanvasElement>();

/** Tanah olah 16×16: kering/basah, dengan tepi gelap di sisi yang tidak berbatasan tanah. */
export function soilTile(wet: boolean, e: Edges) {
  const key = (wet ? 1 : 0) | (e.n ? 2 : 0) | (e.s ? 4 : 0) | (e.w ? 8 : 0) | (e.e ? 16 : 0);
  const hit = soilCache.get(key);
  if (hit) return hit;
  const c = mkc(16, 16);
  const x = ctx2d(c);
  const T: Ch[] = wet ? ["l", "s", "s", "d", "n"] : ["e", "l", "l", "s", "d"];
  const up: Partial<Record<Ch, Ch>> = { s: "l", d: "s", n: "d", l: "e", e: "e" };
  const dn: Partial<Record<Ch, Ch>> = { e: "l", l: "s", s: "d", d: "n", n: "n" };
  for (let py = 0; py < 16; py++) {
    for (let p = 0; p < 16; p++) {
      let k = T[(py + 1) % 5];
      const hh = h2(ART_SEED, p * 5 + key * 31, py * 7 + 3);
      if (hh < 0.07) k = dn[k] ?? k;
      else if (hh < 0.11) k = up[k] ?? k;
      if ((e.n && py === 0) || (e.s && py === 15) || (e.w && p === 0) || (e.e && p === 15)) k = "k";
      else if ((e.n && py === 1) || (e.w && p === 1)) k = hh < 0.2 ? "l" : "e";
      else if ((e.s && py === 14) || (e.e && p === 14)) k = hh < 0.2 ? "d" : "s";
      px(x, k, p, py, 1, 1);
    }
  }
  soilCache.set(key, c);
  return c;
}

export function drawFence(c: CanvasRenderingContext2D, x: number, y: number, nb: Edges, post: boolean) {
  const F = (k: Ch, X: number, Y: number, w: number, h: number) => px(c, k, x + X, y + Y, w, h);
  if (nb.w || nb.e) {
    const x0 = nb.w ? 0 : 6;
    const x1 = nb.e ? 16 : 10;
    for (const r0 of [3, 9]) {
      F("k", x0, r0, x1 - x0, 5);
      F("e", x0, r0 + 1, x1 - x0, 1);
      F("l", x0, r0 + 2, x1 - x0, 1);
      F("s", x0, r0 + 3, x1 - x0, 1);
    }
  }
  if (nb.n || nb.s) {
    const y0 = nb.n ? 0 : 3;
    const y1 = nb.s ? 16 : 13;
    F("k", 6, y0, 4, y1 - y0);
    F("e", 7, y0, 1, y1 - y0);
    F("s", 8, y0, 1, y1 - y0);
  }
  if (post) {
    F("k", 5, 1, 6, 15);
    F("l", 6, 2, 4, 13);
    F("e", 6, 2, 1, 13);
    F("s", 9, 2, 1, 13);
    F("e", 6, 2, 4, 1);
    F("d", 8, 7, 1, 2);
    F("d", 7, 11, 1, 1);
  }
}

export function drawTrough(c: CanvasRenderingContext2D, x: number, y: number, full: boolean) {
  const F = (k: Ch, X: number, Y: number, w: number, h: number) => px(c, k, x + X, y + Y, w, h);
  F("k", 0, 6, 16, 9);
  F("l", 1, 7, 14, 7);
  F("e", 1, 7, 14, 1);
  F("s", 1, 12, 14, 1);
  F("d", 1, 13, 14, 1);
  F("d", 5, 11, 1, 2);
  F("d", 10, 11, 1, 2);
  F("k", 2, 8, 12, 3);
  F(full ? "y" : "n", 3, 8, 10, 2);
  if (full) {
    F("c", 4, 8, 1, 1);
    F("o", 6, 9, 1, 1);
    F("c", 9, 8, 1, 1);
    F("o", 11, 9, 1, 1);
    F("e", 7, 8, 1, 1);
  }
  F("k", 2, 15, 2, 1);
  F("k", 12, 15, 2, 1);
}

export function drawWell(c: CanvasRenderingContext2D, x: number, y: number) {
  const F = (k: Ch, X: number, Y: number, w: number, h: number) => px(c, k, x + X, y + Y, w, h);
  F("k", 1, 3, 4, 9);
  F("l", 2, 4, 1, 7);
  F("s", 3, 4, 1, 7);
  F("k", 11, 3, 4, 9);
  F("l", 12, 4, 1, 7);
  F("s", 13, 4, 1, 7);
  F("k", 5, 0, 6, 1);
  F("k", 3, 1, 10, 1);
  F("o", 4, 1, 4, 1);
  F("r", 8, 1, 4, 1);
  F("k", 1, 2, 14, 1);
  F("o", 2, 2, 4, 1);
  F("r", 6, 2, 8, 1);
  F("k", 0, 3, 16, 2);
  F("x", 1, 3, 14, 1);
  F("e", 7, 5, 1, 3);
  F("k", 6, 7, 4, 3);
  F("m", 7, 8, 2, 1);
  F("M", 7, 8, 1, 1);
  F("k", 1, 9, 14, 7);
  F("b", 3, 9, 10, 1);
  F("a", 4, 9, 2, 1);
  F("M", 2, 10, 12, 1);
  F("m", 2, 11, 12, 4);
  F("z", 5, 11, 1, 2);
  F("z", 10, 11, 1, 2);
  F("z", 2, 13, 12, 1);
  F("z", 7, 14, 1, 1);
  F("z", 12, 14, 1, 1);
  F("M", 3, 11, 1, 1);
  F("M", 8, 11, 1, 1);
  F("M", 4, 14, 1, 1);
  F("M", 9, 14, 1, 1);
}

/* ── kit ───────────────────────────────────────────────────────────────── */

export type FarmArt = {
  S: Record<SpriteKey, HTMLCanvasElement>;
  /** cermin horizontal dari S */
  SF: Record<SpriteKey, HTMLCanvasElement>;
  crops: Record<string, CropArt>;
  barn: HTMLCanvasElement;
  house: HTMLCanvasElement;
  hay: HTMLCanvasElement;
  lamp: HTMLCanvasElement;
  scarecrow: HTMLCanvasElement;
  interior: HTMLCanvasElement;
};

let art: FarmArt | null = null;

/** Dibuat sekali saat pertama dipakai (beberapa milidetik). */
export function getArt(): FarmArt {
  if (art) return art;
  const S = {} as Record<SpriteKey, HTMLCanvasElement>;
  const SF = {} as Record<SpriteKey, HTMLCanvasElement>;
  for (const [k, rows] of Object.entries(SPRITES) as [SpriteKey, string[]][]) {
    const size = ICONS.has(k) ? 8 : 16;
    S[k] = fromRows(rows, size, size);
    SF[k] = flip(S[k]);
  }
  art = {
    S,
    SF,
    crops: buildCrops(S.seed),
    barn: buildBarn(),
    house: buildHouse(),
    hay: buildHay(),
    lamp: buildLamp(),
    scarecrow: buildScarecrow(),
    interior: buildInterior(),
  };
  return art;
}
