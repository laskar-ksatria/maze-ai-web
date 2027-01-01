/**
 * Bangunan besar tempat robot berdiri di depan pintunya: gerbang labirin, rumah Alcyone, kantor pos, dan
 * lumbung. Digambar sekali dari kode dengan palet kit masing-masing; gerbangnya dari tile kit Maze.
 */
import { P as FARM, ctx2d, mkc } from "@/lib/farm/art";
import { bayer, dither, h2 } from "@/lib/farm/noise";
import { tile, wallMask, type Kit } from "@/lib/kit/kit";
import { getMailArt, tiny } from "@/lib/mail/art";
import { K, box } from "@/lib/mail/palette";
import { mix, paint, rgb, type Rgb } from "@/lib/scene/sky";

export const DOOR_W = 150;
export const DOOR_H = 116;
const MID = DOOR_W / 2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Setengah lebar dinding depan lumbung (atap mansard) pada baris `y`. */
function barnHalf(y: number) {
  if (y < 30) return Math.round(lerp(3, 44, (y - 8) / 22));
  if (y < 58) return Math.round(lerp(44, 64, (y - 30) / 28));
  return 60;
}

export function paintBarn() {
  const cv = mkc(DOOR_W, DOOR_H);
  const c = ctx2d(cv);
  const px = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);

  // dinding papan merah
  for (let y = 8; y < DOOR_H; y++) {
    const half = barnHalf(y);
    for (let x = MID - half; x < MID + half; x++) {
      const plank = (((x - MID) % 7) + 7) % 7;
      const n = h2(5, Math.floor((x - MID) / 7), Math.floor(y / 11));
      let color: string = n > 0.72 ? "#d4523f" : FARM.r;
      if (plank === 0) color = FARM.x;
      else if (plank === 1 && n < 0.5) color = "#d4523f";
      else if (h2(9, x, y) > 0.985) color = FARM.x;
      // bayangan jatuh di bawah atap
      if (y >= 58 && y < 62) color = FARM.x;
      px(color, x, y, 1, 1);
    }
  }
  // atap: sirap cokelat setebal 8 mengikuti lereng, lis krem di dalamnya
  for (let y = 2; y < 62; y++) {
    const half = y < 8 ? Math.round(lerp(0, 5, (y - 2) / 6)) : barnHalf(Math.min(57, y));
    for (const side of [-1, 1]) {
      const at = (d: number) => (side < 0 ? MID - half - d - 1 : MID + half + d);
      for (let d = -5; d < 8; d++) {
        const x = at(d);
        if (y < 8 && Math.abs(x + 0.5 - MID) > half + 8) continue;
        const color = d === 7 || d === -5 ? FARM.k : d < -1 ? (d === -2 ? FARM.e : FARM.c) : d === -1 ? FARM.k : (y + (d >> 1)) % 4 === 0 ? FARM.d : h2(3, x >> 1, y) > 0.7 ? FARM.l : FARM.s;
        if (y >= 8 || d >= -1) px(color, x, y, 1, 1);
      }
    }
  }
  px(FARM.k, MID - 7, 1, 14, 1);
  px(FARM.l, MID - 6, 2, 12, 2);
  for (const x of [3, DOOR_W - 11]) px(FARM.k, x, 61, 8, 1);

  // loteng jerami dengan balok derek
  px(FARM.k, MID - 15, 27, 30, 24);
  px(FARM.c, MID - 14, 28, 28, 22);
  px(FARM.k, MID - 12, 30, 24, 18);
  px(FARM.n, MID - 11, 31, 22, 17);
  for (let x = 0; x < 22; x++) {
    const top = 5 + Math.round(Math.abs(Math.sin(x * 0.55)) * 3);
    for (let y = top; y < 17; y++) px(h2(7, x, y) > 0.66 ? FARM.o : h2(8, x, y) > 0.5 ? "#ffe28a" : FARM.y, MID - 11 + x, 31 + y, 1, 1);
  }
  px(FARM.k, MID - 2, 19, 4, 9);
  px(FARM.l, MID - 1, 20, 2, 7);

  // pintu besar terbuka: dalamnya gelap hangat, daunnya terlipat ke kiri dan kanan
  const top = 60;
  const h = DOOR_H - top;
  px(FARM.k, MID - 46, top - 1, 92, h + 1);
  px(FARM.c, MID - 45, top, 90, 3);
  px(FARM.e, MID - 45, top + 2, 90, 1);
  px(FARM.k, MID - 27, top + 3, 54, h - 3);
  for (let y = 0; y < h - 4; y++)
    for (let x = 0; x < 52; x++) {
      const d = Math.hypot((x - 26) / 26, (y - h + 10) / 44);
      const v = d + (h2(2, x >> 1, y >> 1) - 0.5) * 0.18;
      px(v < 0.42 ? FARM.s : v < 0.72 ? FARM.d : FARM.n, MID - 26 + x, top + 4 + y, 1, 1);
    }
  for (const side of [-1, 1]) {
    const x = side < 0 ? MID - 45 : MID + 28;
    px(FARM.r, x, top + 3, 17, h - 3);
    for (let i = 3; i < 17; i += 5) px(FARM.x, x + i, top + 3, 1, h - 3);
    px(FARM.c, x, top + 3, 17, 3);
    px(FARM.c, x, DOOR_H - 5, 17, 3);
    px(FARM.c, x, top + 3, 3, h - 5);
    px(FARM.c, x + 14, top + 3, 3, h - 5);
    for (let i = 0; i < h - 11; i++) {
      const k = Math.round((i / (h - 12)) * 9);
      px(FARM.c, x + 3 + k, top + 6 + i, 2, 1);
      px(FARM.c, x + 12 - k, top + 6 + i, 2, 1);
    }
    px(FARM.k, side < 0 ? x + 17 : x - 1, top + 3, 1, h - 3);
  }
  // garis luar dinding
  for (const x of [MID - 61, MID + 60]) px(FARM.k, x, 62, 1, DOOR_H - 62);
  px(FARM.z, MID - 60, DOOR_H - 3, 15, 3);
  px(FARM.m, MID - 60, DOOR_H - 3, 15, 1);
  px(FARM.z, MID + 46, DOOR_H - 3, 14, 3);
  px(FARM.m, MID + 46, DOOR_H - 3, 14, 1);
  return cv;
}

const BRICK = { mid: "#b5573f", hi: "#cc7152", lo: "#96432f", joint: "#7c3628" } as const;
const SLATE = { mid: "#4a4a70", hi: "#6a6895", lo: "#353454" } as const;

/** Jendela yang bisa menyala saat kursor mendekat: [x, y, w, h] di gambar kantor pos. */
export const POST_WINDOWS: [number, number, number, number][] = [
  [18, 50, 15, 19], [117, 50, 15, 19], [18, 82, 15, 19], [117, 82, 15, 19],
];

export function paintPostOffice() {
  const cv = mkc(DOOR_W, DOOR_H);
  const c = ctx2d(cv);
  const px = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);
  const bricks = (x0: number, y0: number, w: number, h: number) => {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        const row = Math.floor(y / 4);
        const bx = x + (row % 2) * 4;
        const n = h2(4, Math.floor(bx / 8), row);
        px(y % 4 === 3 || bx % 8 === 7 ? BRICK.joint : n > 0.78 ? BRICK.hi : n < 0.2 ? BRICK.lo : BRICK.mid, x, y, 1, 1);
      }
  };

  // badan dan menara jam di tengah
  px(K.ink, 8, 36, 134, 80);
  bricks(9, 38, 132, 78);
  px(K.ink, MID - 25, 8, 50, 32);
  bricks(MID - 24, 10, 48, 30);
  // atap menara: limas batu tulis
  for (let y = 0; y < 10; y++) {
    const half = 8 + y * 2;
    px(K.ink, MID - half - 1, y, half * 2 + 2, 1);
    for (let x = MID - half; x < MID + half; x++) px((x + y * 3) % 6 === 0 || y % 3 === 2 ? SLATE.lo : y < 2 ? SLATE.hi : SLATE.mid, x, y, 1, 1);
  }
  px(K.ink, MID - 29, 9, 58, 4);
  px("#f4ecd8", MID - 28, 10, 56, 2);
  // sisi atas badan: genting pendek dan lis batu
  for (const [x, w] of [[5, 45], [100, 45]] as const) {
    px(K.ink, x, 29, w, 8);
    for (let y = 30; y < 36; y++) for (let q = x + 1; q < x + w - 1; q++) px(y === 30 ? SLATE.hi : (q + (y >> 1) * 3) % 6 === 0 ? SLATE.lo : SLATE.mid, q, y, 1, 1);
  }
  px(K.ink, 4, 36, 142, 5);
  px("#f4ecd8", 5, 37, 140, 2);
  px("#c9bfa8", 5, 39, 140, 1);
  for (const x of [9, 47, 99, 137]) {
    px("#f4ecd8", x, 41, 4, 75);
    px("#c9bfa8", x + 3, 41, 1, 75);
  }

  const art = getMailArt();
  c.drawImage(art.clock, MID - 9, 14);

  for (const [x, y, w, h] of POST_WINDOWS) {
    px(K.ink, x - 2, y - 2, w + 4, h + 5);
    px("#f4ecd8", x - 1, y - 1, w + 2, h + 2);
    px(K.ink, x, y, w, h);
    for (let q = y + 1; q < y + h - 1; q++)
      for (let p = x + 1; p < x + w - 1; p++) px(p - x + (q - y) < 12 ? "#5c5a86" : SLATE.mid, p, q, 1, 1);
    px(K.ink, x + (w >> 1), y, 1, h);
    px(K.ink, x, y + 8, w, 1);
    px("#f4ecd8", x - 3, y + h + 1, w + 6, 2);
    px(K.ink, x - 3, y + h + 3, w + 6, 1);
  }

  // papan nama
  px(K.ink, MID - 23, 43, 46, 16);
  px(K.gold, MID - 22, 44, 44, 14);
  px("#ffe28a", MID - 22, 44, 44, 1);
  px(K.goldLo, MID - 22, 56, 44, 2);
  const sign = mkc(18, 5);
  tiny(ctx2d(sign), "POST", 0, 0, K.ink);
  c.drawImage(sign, MID - 15, 46, 36, 10);

  // tenda garis-garis
  for (let i = 0; i < 11; i++) {
    const color = i % 2 ? K.paper : K.blue;
    const lo = i % 2 ? "#d9cdb4" : "#23498f";
    const x = MID - 33 + i * 6;
    px(K.ink, x - 1, 60, 8, 11);
    px(color, x, 61, 6, 7);
    px(lo, x, 66, 6, 3);
    px(color, x + 1, 69, 4, 1);
  }

  // pintu terbuka dengan cahaya lampu di dalam
  const top = 71;
  const h = DOOR_H - top;
  px(K.ink, MID - 34, top, 68, h);
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < 40; x++) {
      const d = Math.hypot((x - 20) / 22, (y - 8) / 40) + (h2(2, x >> 1, y >> 1) - 0.5) * 0.14;
      px(d < 0.4 ? "#ffe7a8" : d < 0.72 ? K.gold : d < 1 ? K.goldLo : K.oakHi, MID - 20 + x, top + 1 + y, 1, 1);
    }
  for (const side of [-1, 1]) {
    const x = side < 0 ? MID - 33 : MID + 21;
    px(K.blue, x, top + 1, 12, h - 1);
    px("#4f7fe0", x, top + 1, 12, 1);
    px("#23498f", x + (side < 0 ? 10 : 0), top + 1, 2, h - 1);
    px(K.ink, x + 2, top + 4, 8, 14);
    px("#8fd0f2", x + 3, top + 5, 6, 12);
    px("#23498f", x + 2, top + 22, 8, 16);
    px(K.gold, side < 0 ? x + 9 : x + 1, top + 20, 2, 2);
  }
  px("#9aa3b2", 9, DOOR_H - 4, 132, 4);
  px("#dfe5ee", 9, DOOR_H - 4, 132, 1);
  px(K.ink, 8, DOOR_H - 5, 1, 5);
  for (let x = MID - 20; x < MID + 20; x += 1) px(x % 2 ? K.goldLo : K.gold, x, DOOR_H - 4, 1, 4);
  return cv;
}

/** Kotak pos pilar merah di tepi jalan. */
export function paintPillarBox() {
  const cv = mkc(20, 38);
  const c = ctx2d(cv);
  box(c, K.ink, 3, 0, 14, 2);
  box(c, K.ink, 1, 2, 18, 6);
  box(c, K.red, 4, 1, 12, 2);
  box(c, K.red, 2, 3, 16, 4);
  box(c, K.redHi, 4, 1, 8, 1);
  box(c, K.redHi, 2, 3, 12, 1);
  box(c, K.ink, 2, 8, 16, 30);
  box(c, K.red, 3, 8, 14, 26);
  box(c, K.redHi, 3, 8, 2, 26);
  box(c, K.redLo, 14, 8, 3, 26);
  box(c, K.led, 5, 12, 10, 2);
  box(c, K.ink, 5, 17, 10, 8);
  box(c, K.paper, 6, 18, 8, 6);
  box(c, K.crease, 7, 20, 6, 1);
  box(c, K.crease, 7, 22, 4, 1);
  box(c, K.coal, 3, 34, 14, 3);
  return cv;
}

const T = 16;
/** gerbang: 9×7 tile, lubangnya 5×5 */
export const GATE_W = 9 * T;
export const GATE_H = 7 * T;

/** Gerbang batu dengan lorong ke pintu keluar. Dilukis seterang siang; malamnya oleh Lantern. */
export function paintGate(kit: Kit) {
  const cv = mkc(GATE_W, GATE_H);
  // hanya dibaca ulang (Lantern), tidak pernah digambar langsung ke layar
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingEnabled = false;
  const mid = GATE_W / 2;

  // lorong: lima bingkai mengecil ke pintu keluar, lantainya jadi anak tangga
  const [floorHi, floorLo, side, sideLo, deep] = ["#c9b78f", "#8d7f6c", "#575a6f", "#3b3f55", "#191d2b"].map(rgb);
  const hall = paint(80, 80, (x, y) => {
    const dx = (x + 0.5 - 40) / 40;
    const dy = y < 20 ? (20 - y) / 20 : (y - 20) / 60;
    const t = Math.max(Math.abs(dx), dy);
    const ring = Math.floor(t * 6);
    const rim = t * 6 - ring;
    const floor = dy >= Math.abs(dx) && y > 20;
    let color: Rgb = floor ? (rim > 0.55 ? floorHi : floorLo) : y < 20 && dy > Math.abs(dx) ? sideLo : rim > 0.86 ? sideLo : side;
    color = mix(deep, color, 0.25 + (ring / 6) * 0.75);
    return bayer(x, y) > 0.9 && !floor ? sideLo : color;
  });
  c.drawImage(hall, mid - 40, GATE_H - 80);

  const solid = (x: number, k: number) => k < 1 || (x >= 0 && x < 9 && k <= 7 && !(k <= 5 && x > 1 && x < 7) && !(k === 7 && x % 2));
  for (let x = 0; x < 9; x++)
    for (let k = 1; k <= 7; k++)
      if (solid(x, k)) tile(kit, c, kit.tiles.wall[wallMask(solid(x, k + 1), solid(x + 1, k), solid(x, k - 1), solid(x - 1, k))], x * T, GATE_H - k * T);
  // gagang obor di kedua pilar
  for (const s of [-1, 1]) {
    box(c, "#0d0f14", mid + s * 56 - 2, GATE_H - 58, 4, 12);
    box(c, "#8f5f32", mid + s * 56 - 1, GATE_H - 57, 2, 10);
  }
  return cv;
}

export const NAP_W = 168;
export const NAP_H = 126;
const NM = NAP_W / 2;
/** bintang di ujung topi atapnya, titik tengah */
export const NAP_STAR: [number, number] = [NM + 71, 46];

/**
 * Rumah Alcyone: kamar tidurnya terbuka ke depan seperti rumah boneka, atapnya topi tidur dengan bintang di
 * ujungnya. Isi kamar dan warnanya dari desain maskot: jendela Pleiades, lampu meja, rak buku, tempat tidur.
 */
export function paintNapHouse() {
  const cv = mkc(NAP_W, NAP_H);
  const c = ctx2d(cv);
  const px = (color: string, x: number, y: number, w: number, h: number) => box(c, color, x, y, w, h);
  const [ink, shell, shellLo, cream, creamLo, cap, capHi, capLo] = ["#10162e", "#e6edf6", "#aeb9cc", "#f4f1e8", "#cfc8b6", "#3f7fd1", "#79a6e6", "#2a5690"];
  const top = 58;

  // dinding luar dan isi kamar
  px(ink, NM - 64, top, 128, NAP_H - top);
  px(shell, NM - 63, top, 126, NAP_H - top);
  px(shellLo, NM + 57, top, 6, NAP_H - top);
  px(ink, NM - 58, top, 116, NAP_H - top);
  const floor = NAP_H - 20;
  for (let y = top; y < floor; y++)
    for (let x = NM - 57; x < NM + 57; x++) {
      // cahaya lampu meja menyebar di dinding, tepinya di-dither
      const d = Math.hypot(x - (NM - 41), (y - 88) * 1.15) / 40 + dither(x, y) * 0.24;
      const stripe = Math.floor((x - NM + 64) / 8) % 2;
      px(d < 0.5 ? "#5a5568" : d < 0.85 ? "#37396a" : stripe ? "#202b5a" : "#1c2650", x, y, 1, 1);
    }
  px("#33427e", NM - 57, floor - 4, 114, 4);
  px("#5064a8", NM - 57, floor - 4, 114, 1);
  for (let y = floor; y < NAP_H; y++)
    for (let x = NM - 57; x < NM + 57; x++) {
      const row = Math.floor((y - floor) / 5);
      px((y - floor) % 5 === 0 || (x + row * 17) % 34 === 0 ? "#3a2742" : "#4a3350", x, y, 1, 1);
    }

  // jendela dengan gugus bintang
  px(ink, NM - 29, 63, 30, 25);
  px(shell, NM - 28, 64, 28, 23);
  px("#0c1238", NM - 26, 66, 24, 19);
  px("#17235c", NM - 26, 79, 24, 6);
  for (const [x, y] of [[-22, 70], [-19, 75], [-9, 68], [-6, 73], [-11, 76], [-5, 81], [-23, 81]] as const) px("#9fb4ee", NM + x, y, 1, 1);
  px("#ffffff", NM - 17, 71, 3, 1);
  px("#ffffff", NM - 16, 70, 1, 3);
  px(shell, NM - 15, 66, 1, 19);
  px(cream, NM - 31, 87, 34, 2);
  px(ink, NM - 31, 89, 34, 1);

  // rak buku
  px(ink, NM + 14, 81, 40, 4);
  px("#b9824c", NM + 15, 82, 38, 1);
  px("#9a6638", NM + 15, 83, 38, 1);
  let at = NM + 18;
  for (const [w, h, color] of [[4, 13, "#a8323c"], [3, 11, "#d99a22"], [5, 14, "#2f7a62"], [3, 12, cap], [4, 10, shell], [3, 13, "#7a4a9a"], [5, 11, "#a8323c"]] as const) {
    px(ink, at - 1, 80 - h, w + 2, h + 1);
    px(color, at, 81 - h, w, h);
    px("#ffffff66", at, 83 - h, w, 1);
    at += w + 1;
  }

  // meja kecil dan lampunya, di kiri
  px(ink, NM - 54, 101, 24, NAP_H - 104);
  px("#b9824c", NM - 53, 102, 22, 2);
  px("#8a5a32", NM - 53, 104, 22, NAP_H - 108);
  px("#6e4526", NM - 50, 107, 16, 5);
  px("#ffd36b", NM - 43, 109, 2, 1);
  px("#d99a22", NM - 44, 94, 4, 8);
  px(ink, NM - 50, 82, 16, 13);
  px("#ffd98a", NM - 49, 83, 14, 11);
  px("#fff3cf", NM - 49, 89, 14, 5);

  // tempat tidur, di kanan
  px(ink, NM + 50, 92, 8, NAP_H - 95);
  px("#8a5a32", NM + 51, 93, 6, NAP_H - 97);
  px(ink, NM + 20, 103, 31, 17);
  px(shell, NM + 21, 104, 29, 7);
  px("#ffffff", NM + 41, 100, 9, 5);
  px(cap, NM + 21, 103, 19, 11);
  px(capHi, NM + 21, 106, 19, 2);
  px("#8a5a32", NM + 21, 114, 29, 5);
  px("#6e4526", NM + 22, 119, 4, 3);

  // permadani di depan kaki Alcyone
  px(ink, NM - 30, NAP_H - 6, 60, 6);
  px("#2d4c86", NM - 29, NAP_H - 5, 58, 5);
  px("#5f8bd0", NM - 25, NAP_H - 3, 50, 1);

  // atap topi tidur: kubah yang pucuknya melengkung ke kanan lalu terkulai, makin ke ujung makin kecil
  const base = top - 11;
  const curve = Array.from({ length: 65 }, (_, i) => {
    const t = i / 64;
    const n = 1 - t;
    const at = (p0: number, p1: number, p2: number, p3: number) => n * n * n * p0 + 3 * n * n * t * p1 + 3 * n * t * t * p2 + t * t * t * p3;
    return { x: NM + at(-6, 6, 70, 71), y: at(30, 13, 4, 38), r: 24 - 20 * Math.pow(t, 0.62), t };
  });
  /** warna kain di (x, y), atau null di luar topinya */
  const cloth = (x: number, y: number) => {
    let best = 1;
    let on = curve[0];
    for (const q of curve) {
      const d = Math.hypot(x - q.x, y - q.y) / q.r;
      if (d < best) [best, on] = [d, q];
    }
    const rise = (base - y) / 40;
    const half = rise < 0 || rise > 1 ? 0 : 60 * Math.pow(1 - rise * rise, 0.62);
    const dx = half ? (x - NM + rise * 4) / half : 1;
    const body = Math.abs(dx) < 1;
    if (best >= 1 && !body) return null;
    const tail = best < 1 && on.t > 0.28;
    const along = tail ? 40 + on.t * 62 : base - y + dx * dx * 7;
    const shade = (tail ? (x - on.x) / on.r : dx) + dither(x, y) * 0.22;
    return (along + 3) % 13 < 3 ? (shade > 0.62 ? cap : capHi) : shade > 0.62 ? capLo : cap;
  };
  for (let y = 0; y < base; y++)
    for (let x = NM - 66; x < NAP_W; x++) {
      const color = cloth(x, y);
      if (color) px(cloth(x, y - 1) ? color : capHi, x, y, 1, 1);
      else if (cloth(x - 1, y) || cloth(x + 1, y) || cloth(x, y + 1) || cloth(x, y - 1)) px(ink, x, y, 1, 1);
    }
  px(ink, NM - 70, top - 11, 140, 12);
  px(cream, NM - 69, top - 10, 138, 10);
  px("#ffffff", NM - 69, top - 10, 138, 2);
  px(creamLo, NM - 69, top - 3, 138, 3);
  px(creamLo, NM + 61, top - 10, 8, 10);
  px("#1c2650", NM - 57, top + 1, 114, 2);
  return cv;
}
