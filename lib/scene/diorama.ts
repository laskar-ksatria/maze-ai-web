/**
 * Diorama hero: satu dunia, dua cahaya.
 *
 * Tanah kiri adalah labirin (potongan bawah tanah), tanah kanan adalah kebun. Dunia yang sama
 * digambar dua kali: versi malam (bulan, gelap, lentera) dan versi siang (matahari, awan,
 * tanaman tumbuh). Versi siang lalu ditempel di kanan `seam`, garis fajar dengan tepi dither
 * Bayer. Menggeser seam berarti menggeser malam dan siang, bukan dunianya.
 *
 * Kursor jadi lentera di sisi malam (membuka labirin yang gelap) dan awan hujan di sisi siang
 * (menyiram tanaman). Robotnya sendiri elemen DOM (kit/bot.tsx) yang berdiri di atas canvas ini.
 *
 * Semua ukuran dalam piksel dunia; canvas diperbesar CSS tanpa smoothing (--s di globals.css).
 */
import { P as FARM, ctx2d, getArt, mkc, px, type FarmArt } from "@/lib/farm/art";
import { makeTree } from "@/lib/farm/draw";
import { bayer, dither, h2, rng, vn } from "@/lib/farm/noise";
import { carveMaze, type CarveOp } from "@/lib/maze/carve";
import { exitFrame, floorAt, tile, wallMask, type Kit } from "@/lib/kit/kit";
import { MAZE, clamp, makeAura, makeCloud, makeMoon, makeRays, makeSun, mix, pack, paint, rgb } from "@/lib/scene/sky";

export type Stage = {
  w: number;
  h: number;
  /** tengah layar: batas labirin dan kebun */
  cx: number;
  /** garis tanah, tempat robot berdiri */
  gy: number;
  /** batas atas cakram bulan/matahari, supaya tidak menyentuh teks */
  top: number;
  /** titik tengah tiap robot */
  maze: number;
  farm: number;
  /** area yang tertutup teks atau tombol [x0, y0, x1, y1]: tanpa bintang dan pintu keluar */
  covered: [number, number, number, number][];
};

export type Light = {
  /** posisi garis fajar; kiri malam, kanan siang */
  seam: number;
  pointer: { x: number; y: number } | null;
  /** 0..1, seberapa jauh hero sudah tergulir */
  scroll: number;
  /** 0..1, kemunculan awal (dither) */
  reveal: number;
};

const NIGHT_RGB = rgb(MAZE.night);
const ICE = rgb(FARM.i);
const smooth = (t: number) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};

const T = 16;
/** lebar satu anak tangga dither di garis fajar */
const STEP = 2;

/** 17 pola Bayer 4×4 (0..16 piksel terisi), untuk menghapus atau menyisakan piksel bertahap. */
function bayerPatterns(ctx: CanvasRenderingContext2D) {
  return Array.from({ length: 17 }, (_, level) => {
    const c = mkc(4, 4);
    const x = ctx2d(c);
    for (let i = 0; i < 16; i++) if (bayer(i & 3, i >> 2) * 16 < level) x.fillRect(i & 3, i >> 2, 1, 1);
    return ctx.createPattern(c, "repeat")!;
  });
}

/* ── tanah ─────────────────────────────────────────────────────────────── */

type Crop = { x: number; kind: "corn" | "wheat"; stage: number; wet: number; ripe: number; pop: number };
type Hen = { x: number; to: number; flip: boolean; next: number; moving: boolean };
type Drop = { x: number; y: number; v: number };
type Star = { x: number; y: number; big: boolean; hue: string; beat: number };

/** Versi gelap sebuah sprite, untuk objek hidup di sisi malam. */
function tinted(src: HTMLCanvasElement, k: number, color: string) {
  const c = mkc(src.width, src.height);
  const x = ctx2d(c);
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = "source-atop";
  x.globalAlpha = k;
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

const SHADE = "#0f1830";

export class Diorama {
  private stage!: Stage;
  private R = 40;
  private patterns: CanvasPattern[];
  /** anak tangga dither di tiap sisi garis fajar; lebih sempit di HP supaya tidak mengenai teks */
  private steps = 4;

  private night = mkc(1, 1);
  private day = mkc(1, 1);
  private n2d = ctx2d(this.night);
  private d2d = ctx2d(this.day);

  private nightSky!: HTMLCanvasElement;
  private daySky!: HTMLCanvasElement;
  private land!: HTMLCanvasElement;
  private moon!: HTMLCanvasElement;
  private sun!: HTMLCanvasElement;
  private rays: HTMLCanvasElement[] = [];
  private aura!: HTMLCanvasElement;
  private clouds: { img: HTMLCanvasElement; x: number; y: number; v: number }[] = [];
  private rain!: HTMLCanvasElement;
  private stars: Star[] = [];

  /** tanah malam: tiga tingkat terang, dipilih per piksel oleh cahaya */
  private lit: { y0: number; h: number; tones: [Uint32Array, Uint32Array, Uint32Array]; img: ImageData; out: Uint32Array; lm: Float32Array; c: HTMLCanvasElement } | null = null;
  private lampsAt: [number, number][] = [];
  private windows: [number, number, number, number][] = [];
  /** pintu keluar labirin; null bila tanahnya terlalu tipis untuk memuatnya */
  private exit: [number, number] | null = null;
  /** jalur penjelajahan labirin (DFS, termasuk mundur) */
  private route: [number, number][] = [];

  private crops: Crop[] = [];
  private hens: Hen[] = [];
  private drops: Drop[] = [];
  private cloud = { x: -99, y: -99, on: 0 };
  private nightCrops: FarmArt["crops"];
  private nightHen: HTMLCanvasElement;
  private grow = 0;

  constructor(
    ctx: CanvasRenderingContext2D,
    private kit: Kit,
  ) {
    const A = getArt();
    this.patterns = bayerPatterns(ctx);
    this.nightCrops = Object.fromEntries(
      Object.entries(A.crops).map(([k, v]) => [k, { img: [tinted(v.img[0], 0.72, SHADE), tinted(v.img[1], 0.72, SHADE)], shadow: v.shadow }]),
    ) as FarmArt["crops"];
    this.nightHen = tinted(A.S.chicken, 0.66, SHADE);
  }

  /* ── tata letak ── */

  /** kotak (x, y, size) menyentuh area yang tertutup teks atau tombol? */
  private hidden(x: number, y: number, size = 1) {
    return this.stage.covered.some(([a, b, c, d]) => x + size > a - 3 && x < c + 3 && y + size > b - 3 && y < d + 3);
  }

  layout(stage: Stage) {
    this.stage = stage;
    const { w, h, gy, top, farm } = stage;
    for (const [c, x] of [[this.night, this.n2d], [this.day, this.d2d]] as const) {
      c.width = w;
      c.height = h;
      x.imageSmoothingEnabled = false;
    }
    this.R = clamp(Math.floor((gy - top - 2) / 2), 26, 54);
    this.steps = w < 220 ? 3 : 4;

    const skyH = gy + 8;
    const [night, panel, panel2, wall] = [MAZE.night, MAZE.panel, MAZE.panel2, MAZE.wall].map(rgb);
    this.nightSky = paint(w, skyH, (x, y) => {
      const t = y / gy + dither(x, y) * 0.16;
      return t > 0.97 ? wall : t > 0.82 ? panel2 : t > 0.58 ? panel : night;
    });
    const [azure, milk] = [rgb(FARM.a), rgb(FARM.c)];
    this.daySky = paint(w, skyH, (x, y) => {
      const t = y / gy + dither(x, y) * 0.2;
      return t < 0.1 ? azure : t < 0.84 ? ICE : milk;
    });

    this.moon = makeMoon(this.R);
    this.sun = makeSun(this.R);
    this.rays = [];
    this.aura = makeAura(46);
    this.rain = makeCloud(41, 30);
    this.clouds = [
      { seed: 12, size: 64, x: 0.62, y: 0.1, v: 1.5 },
      { seed: 27, size: 44, x: 0.9, y: 0.36, v: 2.1 },
      { seed: 33, size: 36, x: 0.12, y: 0.24, v: 1.8 },
      { seed: 8, size: 52, x: 0.34, y: 0.06, v: 1.3 },
    ].map((c) => ({ img: makeCloud(c.seed, c.size), x: c.x * w, y: Math.round(c.y * gy), v: c.v }));

    this.stars = [];
    const r = rng(19);
    const count = Math.round((w * gy) / 620);
    for (let i = 0; i < count; i++) {
      const x = Math.floor(r() * w);
      const y = Math.floor(r() * (gy - 26));
      const roll = r();
      if (this.hidden(x, y)) continue;
      this.stars.push({ x, y, big: roll > 0.9, hue: roll > 0.8 ? MAZE.butter : roll > 0.72 ? MAZE.sky : roll > 0.4 ? MAZE.sand : MAZE.steel, beat: r() * 40 });
    }

    this.buildLand();

    // tanaman di permukaan, dari samping petani sampai tepi layar
    this.crops = [];
    const r2 = rng(4);
    for (let x = farm + 27, i = 0; x < w - 2; x += 15, i++)
      this.crops.push({ x, kind: i % 7 < 3 ? "corn" : "wheat", stage: 1 + Math.floor(r2() * 2.4), wet: 0, ripe: 0, pop: 0 });
    this.hens = w - farm > 90 ? [farm + 74, farm + 118].filter((x) => x < w - 12).map((x, i) => ({ x, to: x, flip: i === 0, next: 900 + i * 1300, moving: false })) : [];
  }

  /** Dunia siang: siluet jauh, labirin, tanah kebun, pohon, gudang. Latar langit transparan. */
  private buildLand() {
    const { w, h, cx, gy, maze, farm } = this.stage;
    const R = this.R;
    const A = getArt();

    // siluet jauh: tembok-tembok labirin di kiri, bukit di kanan, makin rendah di belakang robot
    const green = rgb(FARM.G);
    const steel = rgb(MAZE.wall);
    const hillFar = mix(green, ICE, 0.58);
    const hillNear = mix(green, ICE, 0.28);
    const hillTop = mix(rgb(FARM.h), ICE, 0.3);
    const wallFar = mix(steel, ICE, 0.66);
    const wallNear = mix(steel, ICE, 0.46);
    const wallTop = mix(steel, ICE, 0.78);
    const rise = (x: number) => smooth((Math.abs(x - cx) - R * 0.62) / (R * 0.8));
    const tower = (x: number, seed: number, unit: number, lo: number, hi: number) => {
      const b = Math.floor(x / unit);
      const base = lo + h2(seed, b, 3) * (hi - lo);
      // bagian atas bergerigi seperti benteng
      const notch = (x % unit) / unit;
      return base + (h2(seed, b, 8) > 0.45 && (notch < 0.3 || notch > 0.7) ? 2 : 0);
    };
    let far: Uint32Array = new Uint32Array(0);
    const silhouettes = (x: number, y: number) => {
      if (y >= gy) return null;
      const up = gy - y;
      const k = rise(x);
      if (x >= cx) {
        const near = (7 + vn(9, x / 30, 6.5) * 15) * k;
        if (up <= near) return near - up < 2 + dither(x, y) * 2 ? hillTop : hillNear;
        const far = (14 + vn(7, x / 46, 1.5) * 26) * k;
        if (up <= far) return hillFar;
      } else {
        const near = Math.floor(tower(x, 6, 18, 5, 17) * k);
        if (up <= near) return near - up < 1 ? wallTop : (x % 6 === 0 || y % 4 === 0) && h2(2, x, y) > 0.5 ? wallFar : wallNear;
        const far = Math.floor(tower(x + 7, 3, 25, 13, 31) * k);
        if (up <= far) return wallFar;
      }
      return null;
    };
    const land = paint(w, h, silhouettes, (u) => {
      far = u;
    });
    const c = ctx2d(land);

    // labirin: kolom dihitung dari tengah ke kiri supaya tembok terluar tepat di batas kebun
    const cols = Math.ceil(cx / T) | 1;
    const rows = Math.max(5, Math.ceil((h - gy) / T) | 1);
    const x0 = cx - cols * T;
    const ops: CarveOp[] = [];
    const grid = carveMaze(23, cols, rows, 2, ops);
    const solid = (x: number, y: number) => y >= rows || x < 0 || (y >= 0 && x < cols && grid[y][x] === 1);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const X = x0 + x * T;
        const Y = gy + y * T;
        if (grid[y][x] === 1) tile(this.kit, c, this.kit.tiles.wall[wallMask(solid(x, y - 1), solid(x + 1, y), solid(x, y + 1), solid(x - 1, y))], X, Y);
        else tile(this.kit, c, floorAt(this.kit, x, y), X, Y);
      }
    // rute penjelajah = urutan galian DFS, lalu pintu keluar di sel terjauh dari awal
    const stack: [number, number][] = [];
    this.route = [];
    this.exit = null;
    let deepest = 0;
    for (const op of ops) {
      if (op.k === "dig") {
        if (op.wall) this.route.push(op.wall);
        stack.push(op.cell);
        this.route.push(op.cell);
        const X = x0 + op.cell[0] * T;
        const Y = gy + op.cell[1] * T;
        if (stack.length > deepest && X >= 4 && Y < h - 30 && !this.hidden(X, Y, T)) {
          deepest = stack.length;
          this.exit = [X, Y];
        }
      } else if (op.k === "back") {
        const from = stack.pop();
        const to = stack.at(-1);
        if (from && to) this.route.push([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to);
      }
    }
    this.route = this.route.map(([x, y]) => [x0 + x * T, gy + y * T]);

    // gerbang labirin di permukaan (imbangan gudang di sisi kebun) dan sisa tembok di sekitarnya
    const above = new Set<string>();
    const put = (x: number, k: number) => above.add(`${x},${k}`);
    const last = Math.floor((maze - 34 - x0) / T) - 1; // kolom terakhir sebelum robot dan lampu
    const gate = last >= 4 ? Math.max(Math.ceil(-x0 / T), last - 6) : -9;
    if (gate >= 0) {
      for (const k of [1, 2, 3]) for (const dx of [0, 2]) put(gate + dx, k);
      put(gate + 1, 3);
    }
    for (let x = 0; x <= last; x++) {
      if (x >= gate - 1 && x <= gate + 3) continue;
      if (h2(31, x, 5) > 0.42) put(x, 1);
      if (h2(31, x, 5) > 0.82) put(x, 2);
    }
    if (gate >= 0) {
      // lubang gerbang: tangga turun ke labirin
      const X = x0 + (gate + 1) * T;
      c.fillStyle = MAZE.night;
      c.fillRect(X, gy - 2 * T, T, 2 * T);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i < 2 ? MAZE.panel2 : MAZE.wall;
        c.fillRect(X + i * 2, gy - 4 * (4 - i) + 8, T - i * 4, 4);
      }
    }
    for (const key of above) {
      const [x, k] = key.split(",").map(Number);
      const on = (dx: number, dk: number) => k + dk < 1 || above.has(`${x + dx},${k + dk}`);
      tile(this.kit, c, this.kit.tiles.wall[wallMask(on(0, 1), on(1, 0), on(0, -1), on(-1, 0))], x0 + x * T, gy - k * T);
    }

    // tanah kebun: rumput menetes di tepi, lapisan tanah, batu
    const soil = paint(w - cx, h - gy, (p, y) => {
      const x = p + cx;
      const blade = 3 + Math.floor(vn(13, x / 2.6, 2) * 5);
      if (y < blade) return rgb(y === 0 ? (h2(4, x, 1) > 0.35 ? FARM.h : FARM.G) : y === blade - 1 ? FARM.q : y < 3 ? FARM.G : FARM.v);
      const t = y / 70 + (vn(17, x / 11, y / 6) - 0.5) * 0.34 + dither(x, y) * 0.1;
      const speck = h2(8, x * 3, y * 5);
      if (speck < 0.012) return rgb(FARM.e);
      if (speck > 0.985) return rgb(FARM.n);
      return rgb(t < 0.2 ? FARM.l : t < 0.52 ? FARM.s : t < 0.92 ? FARM.d : FARM.n);
    });
    c.drawImage(soil, cx, gy);
    const r = rng(52);
    for (let i = 0; i < (w - cx) / 13; i++) {
      const X = cx + 6 + Math.floor(r() * (w - cx - 14));
      const Y = gy + 13 + Math.floor(r() * (h - gy - 44));
      const n = 3 + Math.floor(r() * 4);
      px(c, "k", X - 1, Y, n + 2, 3);
      px(c, "k", X, Y - 1, n, 5);
      px(c, "m", X, Y, n, 3);
      px(c, "M", X, Y, n - 1, 1);
      px(c, "z", X + 1, Y + 2, n - 1, 1);
    }

    // penghuni permukaan, dari belakang ke depan
    this.lampsAt = [];
    this.windows = [];
    const lamp = (x: number) => {
      c.drawImage(A.lamp, x, gy - 22);
      this.lampsAt.push([x + 8, gy - 17]);
    };
    const tree = (x: number, seed: number) => c.drawImage(makeTree(seed, 3), x, gy - 29);
    const barn = (x: number) => {
      c.drawImage(A.barn, x, gy - 46);
      this.windows.push([x + 41, gy - 19, 9, 7], [x + 30, gy - 36, 4, 3]);
    };
    if (maze - 24 > 44) lamp(maze - 50);
    const right = farm + 26;
    const room = w - right;
    if (room > 170) {
      tree(right + 6, 811);
      c.drawImage(A.house, right + 34, gy - 46);
      this.windows.push([right + 42, gy - 13, 6, 5], [right + 85, gy - 13, 6, 5]);
      tree(right + 96, 402);
      barn(w - 70);
    } else if (room > 96) {
      tree(right + 4, 811);
      tree(right + 25, 402);
      barn(w - 72);
    } else {
      tree(right + 8, 811);
    }

    // paling bawah larut ke warna halaman, jadi hero menyambung ke section berikutnya
    const img = c.getImageData(0, 0, w, h);
    const u = new Uint32Array(img.data.buffer);
    const page = pack(...NIGHT_RGB);
    for (let y = h - 34; y < h; y++)
      for (let x = 0; x < w; x++) if ((y - h + 35) / 32 > bayer(x, y) + 0.04) u[y * w + x] = page;
    c.putImageData(img, 0, 0);
    this.land = land;
    this.buildNightLand(u, far);
  }

  /** Tiga tingkat terang tanah malam: gelap (cahaya bulan), remang, dan terang lentera. */
  private buildNightLand(day: Uint32Array, far: Uint32Array) {
    const { w, h, gy } = this.stage;
    const y0 = Math.max(0, gy - 52);
    const H = h - y0;
    const u = day.subarray(y0 * w);
    const tones = [0, 1, 2].map(() => new Uint32Array(w * H)) as [Uint32Array, Uint32Array, Uint32Array];
    const page = pack(...NIGHT_RGB);
    for (let i = 0; i < u.length; i++) {
      const v = u[i];
      if (v >>> 24 === 0) continue;
      if (v === page) {
        for (const t of tones) t[i] = page;
        continue;
      }
      const r = v & 255;
      const g = (v >> 8) & 255;
      const b = (v >> 16) & 255;
      // permukaan masih kena cahaya bulan, di bawah tanah hampir hitam
      const below = ((i / w) | 0) + y0 - gy;
      const moon = below < 3 ? 1 : clamp(1 - below / 26, 0.42, 1);
      tones[0][i] = pack((r * 0.2 + 8) * moon + 4, (g * 0.23 + 10) * moon + 4, (b * 0.36 + 20) * moon + 5);
      if (far[i + y0 * w] === v) {
        // siluet jauh: terlalu jauh untuk kena lentera
        tones[1][i] = tones[2][i] = tones[0][i];
        continue;
      }
      tones[1][i] = pack(r * 0.5 + 12, g * 0.42 + 10, b * 0.42 + 18);
      tones[2][i] = pack(r * 0.98 + 18, g * 0.86 + 8, b * 0.62);
    }
    const c = mkc(w, H);
    const img = ctx2d(c).createImageData(w, H);
    this.lit = { y0, h: H, tones, img, out: new Uint32Array(img.data.buffer), lm: new Float32Array(w * H), c };
  }

  /* ── malam ── */

  private glow(x: number, y: number, r: number, s = 1) {
    const L = this.lit!;
    const w = this.stage.w;
    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(w - 1, Math.ceil(x + r));
    const yy = y - L.y0;
    const a = Math.max(0, Math.floor(yy - r));
    const b = Math.min(L.h - 1, Math.ceil(yy + r));
    for (let q = a; q <= b; q++)
      for (let p = x0; p <= x1; p++) {
        const d = Math.hypot(p - x, q - yy) / r;
        if (d >= 1) continue;
        const v = (1 - d * d) * s;
        const i = q * w + p;
        if (v > L.lm[i]) L.lm[i] = v;
      }
  }

  private drawNight(clock: number, io: Light) {
    const c = this.n2d;
    const { w, gy, cx, maze, farm } = this.stage;
    const L = this.lit!;
    const R = this.R;
    c.drawImage(this.nightSky, 0, 0);
    const lift = Math.round(io.scroll * gy * 0.22);
    for (const s of this.stars) {
      const on = Math.floor(clock / 180 + s.beat) % 40;
      if (on < 2) continue;
      c.fillStyle = s.hue;
      c.fillRect(s.x, s.y + lift, 1, 1);
      if (s.big && on > 8) {
        c.fillRect(s.x - 1, s.y + lift, 3, 1);
        c.fillRect(s.x, s.y + lift - 1, 1, 3);
      }
    }
    // bintang jatuh, sekali tiap ±7 detik
    const k = clock % 7000;
    if (k < 420) {
      const n = Math.floor(clock / 7000);
      const X = Math.floor(h2(3, n, 1) * cx * 0.8 + cx * 0.2) - Math.floor(k / 12);
      const Y = Math.floor(h2(3, n, 2) * gy * 0.3) + Math.floor(k / 26);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i < 2 ? MAZE.cream : i < 5 ? MAZE.dusk : MAZE.steel;
        c.fillRect(X + i * 2, Y - i, 2, 1);
      }
    }
    c.drawImage(this.moon, cx - R, gy - 2 * R + 4 + Math.round(io.scroll * R * 1.5));

    // lentera berkedip pelan; jari-jarinya berubah per langkah supaya terasa seperti api
    const beat = Math.floor(clock / 140);
    const flick = [0, 1, 0, -1, 1, 0, 0, -2][beat % 8];
    const aw = this.aura.width + flick * 4;
    c.drawImage(this.aura, Math.round(maze - aw / 2), Math.round(gy - 25 - aw / 2), aw, aw);

    L.lm.fill(0);
    this.glow(maze, gy - 18, 66 + flick * 2);
    for (const [x, y] of this.lampsAt) this.glow(x, y, 24 + (beat % 5 === 0 ? -1 : 0), 0.95);
    for (const [x, y, ww, hh] of this.windows) this.glow(x + ww / 2, y + hh / 2, 13, 0.62);
    if (this.exit) this.glow(this.exit[0] + 8, this.exit[1] + 8, 20, 0.9);
    // penjelajah kecil menelusuri labirin dan membuka lorong yang dilewatinya
    const n = this.route.length;
    const pos = clock / 150;
    const i = Math.floor(pos) % n;
    const a = this.route[i];
    const b = this.route[(i + 1) % n];
    const f = i === n - 1 ? 0 : pos % 1;
    const sx = a[0] + (b[0] - a[0]) * f + 8;
    const sy = a[1] + (b[1] - a[1]) * f + 8;
    for (let j = 0; j < 7; j++) {
      const q = this.route[(i - j + n) % n];
      if (i - j >= 0) this.glow(q[0] + 8, q[1] + 8, 15 - j, 0.95 - j * 0.11);
    }
    if (io.pointer) this.glow(io.pointer.x, io.pointer.y, 34 + flick);

    const [dark, dim, lit] = L.tones;
    const { lm, out } = L;
    for (let q = 0, o = 0; q < L.h; q++)
      for (let p = 0; p < w; p++, o++) {
        const v = lm[o];
        if (v === 0) {
          out[o] = dark[o];
          continue;
        }
        const t = v + bayer(p, q) * 0.34 - 0.17;
        out[o] = t > 0.56 ? lit[o] : t > 0.2 ? dim[o] : dark[o];
      }
    const lc = L.c.getContext("2d")!;
    lc.putImageData(L.img, 0, 0);
    c.drawImage(L.c, 0, L.y0);

    // yang menyala sendiri
    for (const [x, y, ww, hh] of this.windows) {
      px(c, "y", x, y, ww, hh);
      px(c, "c", x, y, Math.ceil(ww / 2), 1);
      px(c, "o", x + (ww >> 1), y, 1, hh);
    }
    for (const [x, y] of this.lampsAt) {
      px(c, "y", x - 2, y - 2, 4, 5);
      px(c, "c", x - 1, y - 1, 2, 2);
    }
    if (this.exit) tile(this.kit, c, exitFrame(this.kit, clock), this.exit[0], this.exit[1]);
    c.fillStyle = MAZE.amber;
    c.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 4, 4);
    c.fillStyle = MAZE.cream;
    c.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2);

    for (const cr of this.crops) this.drawCrop(c, this.nightCrops, cr, 0);
    for (const hen of this.hens) {
      c.drawImage(this.nightHen, Math.round(hen.x) - 8, gy - 15);
      const z = (clock / 900 + hen.x * 0.7) % 3;
      if (z < 2) this.drawZ(c, Math.round(hen.x) + 5, gy - 14 - Math.floor(z * 3));
    }
    // kunang-kunang di atas kebun
    for (let j = 0; j < 14; j++) {
      const X = farm + 20 + ((h2(77, j, 1) * (w - farm - 24)) | 0) + Math.round(Math.sin(clock / 1300 + j) * 7);
      const Y = gy - 6 - ((h2(77, j, 2) * 44) | 0) + Math.round(Math.cos(clock / 1700 + j * 2) * 5);
      const ph = Math.floor(clock / 160 + j * 7) % 12;
      if (ph > 4) continue;
      c.fillStyle = MAZE.lime;
      c.fillRect(X, Y, 1, 1);
      if (ph < 2) {
        c.fillStyle = FARM.G;
        c.fillRect(X - 1, Y, 1, 1);
        c.fillRect(X + 1, Y, 1, 1);
      }
    }
  }

  private drawZ(c: CanvasRenderingContext2D, x: number, y: number) {
    px(c, "c", x, y, 3, 1);
    px(c, "c", x + 1, y + 1, 1, 1);
    px(c, "c", x, y + 2, 3, 1);
  }

  /* ── siang ── */

  private drawCrop(c: CanvasRenderingContext2D, art: FarmArt["crops"], cr: Crop, clock: number) {
    const s = art[cr.stage === 0 ? "seed" : `${cr.kind}${cr.stage}`];
    const sway = Math.floor(clock / 640 + cr.x * 0.07) % 2;
    c.drawImage(s.img[sway], cr.x, this.stage.gy - 21 - (cr.pop > 0 ? 2 : 0));
  }

  private drawDay(clock: number, io: Light) {
    const c = this.d2d;
    const { w, h, cx, gy } = this.stage;
    const R = this.R;
    const A = getArt();
    c.globalCompositeOperation = "source-over";
    c.drawImage(this.daySky, 0, 0);
    const sunk = Math.round(io.scroll * R * 1.5);
    // sinar berputar 6 langkah per jarak baji; tiap langkah digambar sekali lalu disimpan
    const reach = Math.round(R * 1.75);
    const turn = Math.floor(clock / 260) % 6;
    this.rays[turn] ??= makeRays(R, reach, turn / 6);
    c.drawImage(this.rays[turn], cx - reach, gy - R + 4 - reach + sunk);
    c.drawImage(this.sun, cx - R, gy - 2 * R + 4 + sunk);
    const lift = Math.round(io.scroll * gy * 0.3);
    for (const cl of this.clouds) {
      const span = w + cl.img.width * 2;
      const X = ((((cl.x + (clock / 1000) * cl.v) % span) + span) % span) - cl.img.width;
      c.drawImage(cl.img, Math.round(X), cl.y + lift);
    }
    c.drawImage(this.land, 0, 0);
    if (this.exit) tile(this.kit, c, exitFrame(this.kit, clock), this.exit[0], this.exit[1]);
    for (const cr of this.crops) {
      this.drawCrop(c, A.crops, cr, clock);
      if (cr.stage === 3 && cr.ripe > 4200) c.drawImage(A.S.star, cr.x + 4, gy - 30 - Math.floor((cr.ripe - 4200) / 90));
    }
    for (const hen of this.hens) {
      const hop = hen.moving && Math.floor(clock / 110) % 2 ? -1 : 0;
      const peck = !hen.moving && Math.floor((clock + hen.x * 31) / 380) % 5 === 0 ? 1 : 0;
      c.drawImage(hen.flip ? A.SF.chicken : A.S.chicken, Math.round(hen.x) - 8, gy - 15 + hop + peck);
    }
    for (const d of this.drops) {
      px(c, "W", Math.round(d.x), Math.round(d.y), 1, 3);
      px(c, "i", Math.round(d.x), Math.round(d.y), 1, 1);
    }
    if (this.cloud.on > 0) {
      c.globalAlpha = Math.ceil(this.cloud.on * 4) / 4;
      c.drawImage(this.rain, Math.round(this.cloud.x - this.rain.width / 2), Math.round(this.cloud.y - 8));
      c.globalAlpha = 1;
    }

    // buang bagian kiri garis fajar, dengan tepi dither
    const n = this.steps * 2;
    const edge = Math.round(io.seam) - STEP * this.steps;
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    if (edge > 0) c.fillRect(0, 0, edge, h);
    for (let i = 0; i < n; i++) {
      c.fillStyle = this.patterns[16 - Math.round(((i + 1) / (n + 1)) * 16)];
      c.fillRect(edge + i * STEP, 0, STEP, h);
    }
    c.globalCompositeOperation = "source-over";
  }

  /* ── hidup ── */

  private live(dt: number, io: Light) {
    const { gy, w, farm } = this.stage;
    const over = io.pointer && io.pointer.x > io.seam + 8 && io.pointer.y < gy + 10;
    const cl = this.cloud;
    if (over && io.pointer) {
      const k = cl.on > 0.05 ? Math.min(1, dt / 130) : 1;
      cl.x += (io.pointer.x - cl.x) * k;
      cl.y += (Math.min(io.pointer.y, gy - 34) - cl.y) * k;
      cl.on = Math.min(1, cl.on + dt / 160);
      if (this.drops.length < 40 && Math.random() < dt / 26)
        this.drops.push({ x: cl.x - 11 + Math.random() * 22, y: cl.y + 5, v: 0.1 });
    } else cl.on = Math.max(0, cl.on - dt / 220);

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.v = Math.min(0.26, d.v + dt * 0.0006);
      d.y += d.v * dt;
      if (d.y < gy - 8) continue;
      this.drops.splice(i, 1);
      for (const cr of this.crops) if (Math.abs(cr.x + 8 - d.x) < 9) cr.wet += 1;
    }
    this.grow += dt;
    const auto = this.grow > 2300;
    if (auto) this.grow = 0;
    const lucky = auto ? Math.floor(Math.random() * this.crops.length) : -1;
    this.crops.forEach((cr, i) => {
      cr.pop = Math.max(0, cr.pop - dt);
      if (cr.stage < 3 && (cr.wet >= 5 || i === lucky)) {
        cr.stage++;
        cr.wet = 0;
        cr.pop = 120;
      }
      if (cr.stage === 3) {
        cr.ripe += dt;
        if (cr.ripe > 5400) {
          cr.stage = 0;
          cr.ripe = 0;
          cr.wet = 0;
        }
      }
    });
    for (const hen of this.hens) {
      hen.next -= dt;
      if (hen.moving) {
        const d = hen.to - hen.x;
        const step = dt * 0.016;
        if (Math.abs(d) <= step) {
          hen.x = hen.to;
          hen.moving = false;
          hen.next = 700 + Math.random() * 2600;
        } else hen.x += Math.sign(d) * step;
      } else if (hen.next <= 0) {
        hen.to = clamp(hen.x + (Math.random() - 0.5) * 44, farm + 36, w - 10);
        hen.flip = hen.to < hen.x;
        hen.moving = true;
      }
    }
  }

  /** Satu frame. `clock` jam bersama (ms), `dt` jarak dari frame sebelumnya. */
  draw(ctx: CanvasRenderingContext2D, dt: number, clock: number, io: Light) {
    const { w, h } = this.stage;
    if (dt > 0) this.live(dt, io);
    const band = STEP * this.steps;
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    if (io.seam > -band) {
      this.drawNight(clock, io);
      ctx.drawImage(this.night, 0, 0);
    }
    if (io.seam < w + band) {
      this.drawDay(clock, io);
      ctx.drawImage(this.day, 0, 0);
    }
    if (io.reveal < 1) {
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = this.patterns[Math.floor(clamp(io.reveal, 0, 1) * 16)];
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
    }
  }
}
