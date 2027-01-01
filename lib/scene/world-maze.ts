/** Dunia Maze AI: malam, gerbang labirin dari tile kit, dan lorong bawah tanah yang dibuka oleh lentera. */
import { mkc } from "@/lib/farm/art";
import { bayer, h2, rng } from "@/lib/farm/noise";
import { floorAt, tile, wallMask, type Kit } from "@/lib/kit/kit";
import { carveMaze, type CarveOp } from "@/lib/maze/carve";
import { drawGateFire, gateGlows } from "@/lib/scene/door-life";
import { GATE_H, GATE_W, paintGate } from "@/lib/scene/doors";
import { Lantern, type Glow } from "@/lib/scene/lantern";
import { MAZE, makeMoon, pack, paint, rgb } from "@/lib/scene/sky";
import { paintSky, parallax, type Tick, type View, type World } from "@/lib/scene/world";

const T = 16;
/** tinggi gambar tanah di atas dan di bawah garis tanah */
const UP = 130;
const DOWN = 112;
const MOON = 40;

type Star = { x: number; up: number; big: boolean; hue: string; beat: number };

export class MazeWorld implements World {
  private w = 1;
  private h = 1;
  /** titik tengah gerbang di gambar tanah */
  private f = 0;
  private sky = mkc(1, 1);
  private far = mkc(1, 1);
  private lantern: Lantern | null = null;
  private moon = makeMoon(MOON);
  private stars: Star[] = [];
  private route: [number, number][] = [];

  constructor(private kit: Kit) {}

  layout(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.f = Math.ceil(w * 0.82);
    const [night, panel, panel2, wall] = [MAZE.night, MAZE.panel, MAZE.panel2, MAZE.wall].map(rgb);
    this.sky = paintSky(w, h + 80, [[0, wall], [16, panel2], [62, panel], [128, night]]);
    this.paintFar();
    this.stars = [];
    const r = rng(19);
    for (let i = 0; i < (w * h) / 700; i++) {
      const roll = r();
      this.stars.push({
        x: Math.floor(r() * w),
        up: 40 + Math.floor(r() * (h + 30)),
        big: roll > 0.93,
        hue: roll > 0.8 ? MAZE.butter : roll > 0.72 ? MAZE.sky : roll > 0.4 ? MAZE.sand : MAZE.steel,
        beat: r() * 40,
      });
    }
    this.lantern = new Lantern(this.paintLand(), UP);
  }

  /** Siluet tembok di kejauhan, sudah berwarna malam. */
  private paintFar() {
    const W = Math.ceil(this.w * 1.7);
    const [near, far, top] = ["#1c2444", "#151b33", "#2a3560"].map(rgb);
    const tower = (x: number, seed: number, unit: number, lo: number, hi: number) => {
      const b = Math.floor(x / unit);
      const notch = (x % unit) / unit;
      return Math.floor(lo + h2(seed, b, 3) * (hi - lo) + (h2(seed, b, 8) > 0.45 && (notch < 0.3 || notch > 0.7) ? 3 : 0));
    };
    this.far = paint(W, 80, (x, y) => {
      const up = 80 - y;
      const a = tower(x, 6, 21, 10, 34);
      if (up <= a) return a - up < 1 ? top : near;
      return up <= tower(x + 9, 3, 30, 26, 66) ? far : null;
    });
  }

  private paintLand() {
    const { kit, f } = this;
    const W = f + Math.ceil(this.w * 0.9);
    const H = UP + DOWN;
    const cv = mkc(W, H);
    // hanya dibaca ulang (Lantern), tidak pernah digambar langsung ke layar
    const c = cv.getContext("2d", { willReadFrequently: true })!;
    c.imageSmoothingEnabled = false;
    const tiles = kit.tiles;
    // kolom tile disejajarkan dengan gerbang
    const left = f - GATE_W / 2;
    const x0 = (left % T) - T;
    const cols = Math.ceil((W - x0) / T);
    const rows = Math.ceil(DOWN / T);

    // bawah tanah: satu labirin utuh di bawah gerbang, dan labirin lain di kiri kanannya
    const grid = Array.from({ length: rows }, () => Array<number>(cols).fill(1));
    const span = 21;
    const g0 = Math.round((left - x0) / T) - 6;
    const ops: CarveOp[] = [];
    for (let at = g0 - Math.ceil(g0 / (span - 1)) * (span - 1), i = 0; at < cols; at += span - 1, i++) {
      const part = carveMaze(at === g0 ? 23 : 31 + i, span, rows | 1, 2, at === g0 ? ops : undefined);
      for (let y = 0; y < rows; y++) for (let x = 0; x < span; x++) if (at + x >= 0 && at + x < cols && part[y]?.[x] === 0) grid[y][at + x] = 0;
    }
    const solid = (x: number, y: number) => x < 0 || x >= cols || y >= rows || (y >= 0 && grid[y][x] === 1);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const X = x0 + x * T;
        const Y = UP + y * T;
        if (grid[y][x]) tile(kit, c, tiles.wall[wallMask(solid(x, y - 1), solid(x + 1, y), solid(x, y + 1), solid(x - 1, y))], X, Y);
        else tile(kit, c, floorAt(kit, x, y), X, Y);
      }
    // rute penjelajah kecil = urutan galian DFS di labirin tengah, termasuk mundurnya
    const stack: [number, number][] = [];
    const route: [number, number][] = [];
    for (const op of ops) {
      if (op.k === "dig") {
        if (op.wall) route.push(op.wall);
        stack.push(op.cell);
        route.push(op.cell);
      } else if (op.k === "back") {
        const from = stack.pop();
        const to = stack.at(-1);
        if (from && to) route.push([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to);
      }
    }
    this.route = route.map(([x, y]) => [x0 + (g0 + x) * T, UP + y * T]);

    c.drawImage(paintGate(kit), left, UP - GATE_H);
    // sisa tembok rendah di sekelilingnya
    const above = new Set<string>();
    const put = (x: number, k: number) => above.add(`${x},${k}`);
    const gate = Math.round((left - x0) / T);
    for (let x = 0; x < cols; x++) {
      if (x >= gate - 1 && x <= gate + 9) continue;
      const n = h2(31, x, 5);
      if (n > 0.4) put(x, 1);
      if (n > 0.74) put(x, 2);
      if (n > 0.9) put(x, 3);
    }
    for (const key of above) {
      const [x, k] = key.split(",").map(Number);
      const on = (dx: number, dk: number) => k + dk < 1 || above.has(`${x + dx},${k + dk}`);
      tile(kit, c, tiles.wall[wallMask(on(0, 1), on(1, 0), on(0, -1), on(-1, 0))], x0 + x * T, UP - k * T);
    }
    // paling bawah larut ke warna halaman
    const img = c.getImageData(0, 0, W, H);
    const u = new Uint32Array(img.data.buffer);
    const page = pack(...rgb(MAZE.night));
    for (let y = H - 30; y < H; y++) for (let x = 0; x < W; x++) if ((y - H + 31) / 29 > bayer(x, y) + 0.04) u[y * W + x] = page;
    c.putImageData(img, 0, 0);
    return cv;
  }

  live() {}

  draw(c: CanvasRenderingContext2D, { box, fx, gy, calm }: View, { clock, pointer }: Tick) {
    const [x0, y0, x1, y1] = box;
    const { f, kit } = this;
    c.drawImage(this.sky, 0, gy - this.sky.height);
    if (gy < y1) {
      c.fillStyle = MAZE.wall;
      c.fillRect(x0, gy, x1 - x0, y1 - gy);
    }
    for (const s of this.stars) {
      const y = gy - s.up;
      if (y < y0 || s.x < x0 || s.x >= x1) continue;
      if (calm && s.x > calm[0] && s.x < calm[2] && y > calm[1] && y < calm[3]) continue;
      const on = Math.floor(clock / 180 + s.beat) % 40;
      if (on < 2) continue;
      c.fillStyle = s.hue;
      c.fillRect(s.x, y, 1, 1);
      if (s.big && on > 8) {
        c.fillRect(s.x - 1, y, 3, 1);
        c.fillRect(s.x, y - 1, 1, 3);
      }
    }
    // bintang jatuh, sekali tiap ±7 detik
    const k = clock % 7000;
    if (k < 420) {
      const n = Math.floor(clock / 7000);
      const X = Math.floor(fx + 90 - h2(3, n, 1) * 130) - Math.floor(k / 12);
      const Y = Math.floor(gy - 190 + h2(3, n, 2) * 50) + Math.floor(k / 26);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i < 2 ? MAZE.cream : i < 5 ? MAZE.dusk : MAZE.steel;
        c.fillRect(X + i * 2, Y - i, 2, 1);
      }
    }
    c.drawImage(this.moon, fx - MOON + 20 - parallax(fx, this.w, 0.12), gy - 100 - MOON);
    c.drawImage(this.far, Math.round(this.w / 2 - this.far.width / 2) + parallax(fx, this.w), gy - 80);

    // semua sumber cahaya, dalam koordinat gambar tanah
    const ox = Math.round(fx) - f;
    const oy = gy - UP;
    const glows: Glow[] = gateGlows(f, UP, clock);
    const n = this.route.length;
    const pos = clock / 150;
    const i = Math.floor(pos) % n;
    const a = this.route[i];
    const b = this.route[(i + 1) % n];
    const t = i === n - 1 ? 0 : pos % 1;
    const sx = a[0] + (b[0] - a[0]) * t + 8;
    const sy = a[1] + (b[1] - a[1]) * t + 8;
    for (let j = 0; j < 8 && i - j >= 0; j++) {
      const q = this.route[i - j];
      glows.push({ x: q[0] + 8, y: q[1] + 8, r: 17 - j, power: 1 - j * 0.1 });
    }
    if (pointer) glows.push({ x: pointer.x - ox, y: pointer.y - oy, r: 38 });
    this.lantern?.draw(c, x0 - ox, y0 - oy, x1 - x0, y1 - y0, x0, y0, glows);

    drawGateFire(c, kit, Math.round(fx), gy, clock);
    // penjelajah
    c.fillStyle = MAZE.amber;
    c.fillRect(Math.round(sx + ox) - 2, Math.round(sy + oy) - 2, 4, 4);
    c.fillStyle = MAZE.cream;
    c.fillRect(Math.round(sx + ox) - 1, Math.round(sy + oy) - 1, 2, 2);
  }
}
