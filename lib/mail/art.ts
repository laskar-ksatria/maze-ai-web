/**
 * Benda-benda di ruang sortir Mail AI, digambar dari kode dengan palet kit Tukang Pos. Tiap benda
 * dibuat sekali menjadi canvas kecil; lib/mail/room.ts yang menata dan menggerakkannya.
 */
import { ctx2d, mkc } from "@/lib/farm/art";
import { bayer, dither, h2 } from "@/lib/farm/noise";
import { mix, paint, rgb } from "@/lib/scene/sky";
import { K, PAPERS, box } from "@/lib/mail/palette";

type Ctx = CanvasRenderingContext2D;

function make(w: number, h: number, draw: (c: Ctx) => void) {
  const cv = mkc(w, h);
  draw(ctx2d(cv));
  return cv;
}

/* ── huruf 3×5 ─────────────────────────────────────────────────────────── */

const GLYPH: Record<string, string> = {
  A: ".#.#.#####.##.#", B: "##.#.###.#.###.", D: "##.#.##.##.###.", E: "####..##.#..###", I: "###.#..#..#.###",
  L: "#..#..#..#..###", O: "####.##.##.####", P: "##.#.###.#..#..", S: ".###...#...###.", T: "###.#..#..#..#.",
  U: "#.##.##.##.####", X: "#.##.#.#.#.##.#", Y: "#.##.#.#..#..#.",
  M: "#...###.###.#.##...##...#", K: "#.##.###.#.##.#", N: "#..###.##.###..##..#",
  "0": "####.##.##.####", "1": ".#.##..#..#.###", "2": "###..#####..###", "3": "###..#.##..####", "4": "#.##.####..#..#",
  "5": "####..###..####", "6": "####..####.####", "7": "###..#.#..#..#.", "8": "####.#####.####", "9": "####.####..####",
};

export function textWidth(s: string) {
  return [...s].reduce((w, ch) => w + (GLYPH[ch] ? GLYPH[ch].length / 5 : 2) + 1, -1);
}
export function tiny(c: Ctx, s: string, x: number, y: number, color: string) {
  c.fillStyle = color;
  for (const ch of s) {
    const g = GLYPH[ch];
    const w = g ? g.length / 5 : 2;
    if (g) for (let i = 0; i < g.length; i++) if (g[i] === "#") c.fillRect(x + (i % w), y + Math.floor(i / w), 1, 1);
    x += w + 1;
  }
}

/* ── ruangan ───────────────────────────────────────────────────────────── */

/**
 * Panel kayu dan lantai ubin selebar layar. `top` = tepi atas panel, `gy` = garis lantai,
 * `glow` = x jendela: cahaya sorenya jatuh miring di lantai, lengkap dengan bayangan kisinya.
 */
export function paintRoom(w: number, h: number, top: number, gy: number, glow: number | null) {
  const c = (v: string) => rgb(v);
  const [hi, mid, lo, wood, panel, pHi, pLo, base] = [K.woodHi, K.kraft, K.oakHi, K.wood, "#9c6838", K.kraft, K.woodLo, K.base].map(c);
  const [tileA, tileB, grout, joint, speck] = ["#d9c7a2", "#cbb58c", "#b9a27a", "#bfa880", "#c2ab82"].map(c);
  const sun = c("#ffdc8a");
  return paint(w, h, (x, y) => {
    if (y < top) return null;
    let k;
    if (y < gy) {
      const d = y - top;
      const p = x % 32;
      if (d === 0) k = hi;
      else if (d < 3) k = mid;
      else if (d === 3) k = lo;
      else if (y >= gy - 4) k = base;
      else if (d > 6 && y < gy - 6 && p > 3 && p < 29) k = p === 4 || d === 7 ? pLo : p === 28 || y === gy - 7 ? pHi : panel;
      else k = wood;
    } else {
      const d = y - gy;
      const row = Math.floor(d / 9);
      const tx = Math.floor((x + (row % 2) * 8) / 16);
      k = (tx + row) % 2 ? tileA : tileB;
      if (d % 9 === 0) k = grout;
      else if ((x + (row % 2) * 8) % 16 === 0) k = joint;
      else if (h2(6, x, y) < 0.03) k = speck;
      if (d < 2) k = mix(k, c(K.ink), 0.28);
    }
    if (glow !== null && y >= gy) {
      const u = (x - glow - (y - gy) * 1.15) / 58;
      const v = (y - gy) / (h - gy);
      const edge = Math.min(u, 1 - u) * 9;
      if (edge > bayer(x, y) && Math.abs(u - 0.5) > 0.03 && Math.abs(v - 0.62) > 0.03) k = mix(k, sun, 0.5);
    }
    return k;
  });
}

/** Jendela dengan langit senja: matahari sudah di atap kota, lampu-lampu mulai menyala. */
function paintWindow() {
  const W = 44;
  const H = 40;
  const sky = ["#8fd0f2", "#c7ecff", "#fff4d6", "#ffe28a", "#ffb627", "#f08a3c"].map(rgb);
  const view = paint(W - 6, H - 8, (x, y) => {
    const t = y / 24 + dither(x, y) * 0.16;
    const sx = x - 27;
    const sy = y - 21;
    if (sx * sx + sy * sy < 26) return rgb(sx * sx + sy * sy < 12 ? "#fffaf0" : "#ffe28a");
    return sky[Math.min(5, Math.max(0, Math.floor(t * 5.4)))];
  });
  return make(W, H, (c) => {
    box(c, K.ink, 1, 0, W - 2, H - 4);
    box(c, K.oakHi, 2, 1, W - 4, H - 6);
    box(c, K.ink, 3, 2, W - 6, H - 8);
    c.drawImage(view, 4, 3, W - 8, H - 10);
    for (const [x, y, w] of [[4, 21, 8], [11, 17, 7], [18, 23, 8], [25, 25, 5], [30, 19, 10]]) {
      box(c, x === 11 || x === 30 ? "#4a4a70" : "#5c5a86", x, y, w, H - 7 - y);
      for (let q = y + 2; q < H - 8; q += 3) for (let p = x + 1; p < x + w - 1; p += 3) if (h2(4, p, q) > 0.42) box(c, K.butter, p, q, 1, 1);
    }
    box(c, K.ink, 21, 2, 2, H - 8);
    box(c, K.ink, 3, 15, W - 6, 2);
    box(c, K.ink, 0, H - 4, W, 4);
    box(c, K.kraft, 1, H - 4, W - 2, 1);
    box(c, K.oakHi, 1, H - 3, W - 2, 2);
  });
}

/** Lemari sekat berisi surat, dari HTML acuan, ditambah papan nama dan kaki. */
function paintCabinet() {
  return make(82, 74, (c) => {
    box(c, K.ink, 0, 6, 82, 64);
    box(c, K.oak, 2, 8, 78, 60);
    box(c, K.oakHi, 2, 8, 78, 2);
    box(c, K.oakHi, 2, 10, 1, 58);
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 6; k++) {
        const x = 5 + k * 12;
        const y = 12 + r * 14;
        box(c, K.hole, x, y, 11, 12);
        box(c, "#24170c", x, y, 11, 2);
        box(c, "#24170c", x, y, 1, 12);
        const h = h2(13, k * 3, r * 7);
        if (h < 0.46) {
          box(c, K.ink, x + 1, y + 4, 9, 8);
          box(c, PAPERS[(k + r) % 4], x + 1, y + 5, 9, 7);
          box(c, K.red, x + 8, y + 6, 1, 1);
          box(c, K.crease, x + 2, y + 8, 4, 1);
        } else if (h < 0.64) {
          box(c, K.ink, x + 1, y + 3, 9, 9);
          box(c, K.kraft, x + 2, y + 4, 7, 8);
          box(c, K.tape, x + 5, y + 4, 1, 8);
        } else if (h < 0.84)
          for (let q = 0; q < 3; q++) {
            box(c, K.ink, x + 1, y + 6 + q * 2, 9, 2);
            box(c, PAPERS[q], x + 1, y + 6 + q * 2, 9, 1);
          }
      }
    box(c, K.ink, 28, 0, 26, 9);
    box(c, K.gold, 29, 1, 24, 7);
    box(c, K.goldLo, 29, 7, 24, 1);
    tiny(c, "POST", 34, 2, K.ink);
    box(c, K.ink, 4, 70, 6, 4);
    box(c, K.ink, 72, 70, 6, 4);
  });
}

function paintInbox() {
  return make(55, 48, (c) => {
    box(c, K.ink, 0, 0, 55, 48);
    box(c, K.green, 1, 1, 53, 46);
    box(c, K.greenHi, 1, 1, 53, 2);
    box(c, K.greenHi, 1, 1, 1, 43);
    box(c, K.greenLo, 53, 3, 1, 44);
    box(c, K.greenLo, 1, 44, 53, 3);
    for (const [x, y] of [[3, 4], [51, 4], [3, 41], [51, 41]]) box(c, K.greenLo, x, y, 1, 1);
    box(c, K.ink, 6, 11, 43, 22);
    box(c, K.pit, 7, 12, 41, 20);
    box(c, "#16301f", 7, 12, 41, 2);
    box(c, K.ink, 14, 35, 27, 8);
    box(c, K.paper, 15, 36, 25, 6);
    tiny(c, "INBOX", 18, 37, K.greenLo);
  });
}

function paintShredder() {
  return make(40, 32, (c) => {
    box(c, K.ink, 0, 0, 40, 32);
    box(c, K.red, 1, 1, 38, 30);
    box(c, K.redHi, 1, 1, 38, 2);
    box(c, K.redHi, 1, 1, 1, 27);
    box(c, K.redLo, 1, 28, 38, 3);
    box(c, K.redLo, 38, 3, 1, 28);
    box(c, K.led, 4, 4, 32, 3);
    for (let x = 5; x < 34; x += 3) box(c, K.steel, x, 7, 2, 2);
    box(c, K.ink, 2, 12, 20, 9);
    box(c, K.paper, 3, 13, 18, 7);
    tiny(c, "SPAM", 4, 14, K.redLo);
  });
}

/** Keranjang kawat di bawah mesin penghancur. */
function paintBin() {
  return make(42, 28, (c) => {
    box(c, K.ink, 0, 0, 42, 28);
    for (let y = 1; y < 27; y++)
      for (let x = 1; x < 41; x++) box(c, (x + y) % 4 === 0 || x % 6 === 0 ? K.steelLo : "#32353f", x, y, 1, 1);
    box(c, K.steel, 1, 1, 40, 1);
  });
}

function paintScanner() {
  return make(47, 57, (c) => {
    box(c, K.ink, 0, 0, 47, 14);
    box(c, K.ink, 0, 0, 8, 57);
    box(c, K.ink, 39, 0, 8, 57);
    box(c, K.iron, 1, 1, 45, 12);
    box(c, K.iron, 1, 1, 6, 55);
    box(c, K.iron, 40, 1, 6, 55);
    box(c, K.steel, 1, 1, 45, 2);
    box(c, K.steel, 1, 1, 2, 55);
    box(c, K.steel, 40, 14, 2, 42);
    for (let y = 8; y < 52; y += 8) {
      box(c, K.coal, 4, y, 1, 1);
      box(c, K.coal, 44, y, 1, 1);
    }
    box(c, K.led, 8, 13, 31, 2);
    box(c, K.ink, 17, 4, 13, 7);
    // garis bahaya di kaki depan
    for (const x of [1, 40]) for (let y = 47; y < 56; y++) for (let p = 0; p < 6; p++) box(c, (p + y) % 6 < 3 ? K.gold : K.ink, x + p, y, 1, 1);
  });
}

function sack(c: Ctx, x: number, y: number, w: number, h: number, color: string, shade: string) {
  for (let q = 0; q < h; q++) {
    const ins = q < 4 ? 4 - q : 0;
    box(c, K.ink, x + ins - 1, y + q, w - 2 * ins + 2, 1);
    if (q) box(c, color, x + ins, y + q, w - 2 * ins, 1);
    if (q > 3) box(c, shade, x + w - 4, y + q, 4, 1);
  }
  box(c, K.ink, x, y + h, w, 1);
  box(c, K.oakHi, x + w / 2 - 4, y + 2, 8, 2);
  for (let q = 9; q < h - 2; q += 5) box(c, shade, x + 3, y + q, w - 9, 1);
}

const paintSacks = () =>
  make(50, 30, (c) => {
    box(c, K.ink, 6, 1, 11, 7);
    box(c, K.paper, 7, 2, 9, 6);
    sack(c, 2, 5, 23, 24, "#c9a06a", "#b08850");
    sack(c, 26, 11, 21, 18, "#b88f5c", "#9f7845");
  });

function parcel(c: Ctx, x: number, y: number, w: number, h: number) {
  box(c, K.ink, x, y, w, h);
  box(c, K.kraft, x + 1, y + 1, w - 2, h - 2);
  box(c, K.kraftHi, x + 1, y + 1, w - 2, 2);
  box(c, K.woodLo, x + 1, y + h - 3, w - 2, 2);
  box(c, K.tape, x + Math.floor(w / 2) - 1, y + 1, 3, h - 2);
}

const paintParcels = () =>
  make(42, 34, (c) => {
    parcel(c, 4, 2, 19, 15);
    parcel(c, 0, 16, 25, 18);
    parcel(c, 24, 21, 18, 13);
    box(c, K.paper, 4, 23, 6, 4);
    box(c, K.crease, 5, 25, 4, 1);
  });

const paintPlant = () =>
  make(22, 36, (c) => {
    for (const [x, y, dx] of [[10, 22, -2], [11, 20, 2], [9, 18, -1], [12, 16, 1], [10, 14, 0]]) {
      for (let i = 0; i < 12; i++) {
        const px = x + Math.round((dx * i * i) / 46) + (i > 7 ? Math.sign(dx) : 0);
        box(c, K.ink, px - 1, y - i, 4, 1);
      }
      for (let i = 0; i < 11; i++) {
        const px = x + Math.round((dx * i * i) / 46) + (i > 7 ? Math.sign(dx) : 0);
        box(c, i % 4 === 1 ? "#4fae52" : "#2f7a34", px, y - i, 1, 1);
        box(c, "#3e9a42", px + 1, y - i, 1, 1);
      }
    }
    box(c, K.ink, 3, 22, 16, 14);
    box(c, K.red, 4, 23, 14, 12);
    box(c, K.redHi, 4, 23, 14, 2);
    box(c, K.redLo, 15, 25, 3, 10);
  });

const paintClock = () =>
  make(19, 19, (c) => {
    for (let y = 0; y < 19; y++)
      for (let x = 0; x < 19; x++) {
        const d = Math.hypot(x - 9, y - 9);
        if (d < 9.4) box(c, d > 8.2 ? K.ink : d > 6.8 ? K.red : d > 6 ? K.ink : K.paper, x, y, 1, 1);
      }
    for (const [x, y] of [[9, 4], [14, 9], [9, 14], [4, 9]]) box(c, K.ink, x, y, 1, 1);
  });

/** Poster dinding: amplop merah dicoret. */
const paintPoster = () =>
  make(26, 32, (c) => {
    box(c, K.ink, 0, 0, 26, 32);
    box(c, K.paper, 1, 1, 24, 30);
    box(c, K.blue, 1, 1, 24, 21);
    box(c, K.ink, 5, 6, 16, 11);
    box(c, K.paper, 6, 7, 14, 9);
    for (let i = 0; i < 7; i++) {
      box(c, K.crease, 6 + i, 7 + Math.floor(i * 0.7), 1, 1);
      box(c, K.crease, 19 - i, 7 + Math.floor(i * 0.7), 1, 1);
    }
    for (let i = 0; i < 17; i++) box(c, K.red, 4 + i, 3 + i, 3, 2);
    tiny(c, "SPAM", 5, 24, K.ink);
  });

/* ── amplop ────────────────────────────────────────────────────────────── */

/** 0 surat, 1 kartu pos bergambar, 2 paket. Ukuran 26×18 termasuk garis luar. */
function paintEnvelope(kind: number, color: string) {
  return make(26, 18, (c) => {
    box(c, K.ink, 0, 0, 26, 18);
    if (kind === 2) {
      box(c, K.kraft, 1, 1, 24, 16);
      box(c, K.kraftHi, 1, 1, 24, 3);
      box(c, K.woodLo, 1, 15, 24, 2);
      box(c, K.tape, 11, 1, 4, 16);
      box(c, K.paper, 3, 8, 7, 5);
      box(c, K.crease, 4, 10, 5, 1);
      return;
    }
    if (kind === 1) {
      box(c, K.paper, 1, 1, 24, 16);
      box(c, "#5aa9e6", 2, 2, 11, 9);
      box(c, K.gold, 9, 3, 2, 2);
      box(c, "#79c64f", 2, 8, 11, 3);
      box(c, "#559a40", 2, 10, 11, 1);
      box(c, K.crease, 14, 2, 1, 14);
      box(c, K.red, 20, 2, 4, 5);
      box(c, K.paper, 21, 3, 2, 1);
      for (let q = 0; q < 3; q++) box(c, K.crease, 16, 9 + q * 2, q === 2 ? 5 : 8, 1);
      for (let q = 0; q < 2; q++) box(c, K.crease, 3, 13 + q * 2, 9 - q * 3, 1);
      return;
    }
    box(c, color, 1, 1, 24, 16);
    c.fillStyle = "rgba(35,32,46,0.3)";
    for (let i = 0; i < 12; i++) {
      c.fillRect(1 + i, 1 + Math.floor(i * 0.62), 1, 1);
      c.fillRect(24 - i, 1 + Math.floor(i * 0.62), 1, 1);
    }
    box(c, K.red, 19, 10, 4, 5);
    box(c, K.paper, 20, 11, 2, 1);
    box(c, K.crease, 4, 12, 11, 1);
    box(c, K.crease, 4, 14, 8, 1);
  });
}

/** Surat berdiri, saat melesat di dalam tabung. */
const paintCapsule = (color: string) =>
  make(12, 17, (c) => {
    box(c, K.ink, 0, 0, 12, 17);
    box(c, color, 1, 1, 10, 15);
    box(c, K.red, 7, 2, 3, 3);
    box(c, K.crease, 3, 8, 5, 1);
    box(c, K.crease, 3, 10, 4, 1);
  });

export type MailArt = ReturnType<typeof build>;

function build() {
  return {
    window: paintWindow(),
    cabinet: paintCabinet(),
    inbox: paintInbox(),
    shredder: paintShredder(),
    bin: paintBin(),
    scanner: paintScanner(),
    sacks: paintSacks(),
    parcels: paintParcels(),
    plant: paintPlant(),
    clock: paintClock(),
    poster: paintPoster(),
    postcard: paintEnvelope(1, K.paper),
    parcel: paintEnvelope(2, K.kraft),
    letters: PAPERS.map((p) => paintEnvelope(0, p)),
    capsules: [...PAPERS, K.kraft].map(paintCapsule),
  };
}

let art: MailArt | null = null;
/** Dibuat sekali saat pertama dipakai. */
export const getMailArt = () => (art ??= build());
