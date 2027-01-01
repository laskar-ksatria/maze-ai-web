/** Dunia Farm AI: siang hari, lumbung merah, dan tanaman yang tumbuh bila disiram awan di ujung kursor. */
import { P as FARM, ctx2d, getArt, mkc, px } from "@/lib/farm/art";
import { makeTree } from "@/lib/farm/draw";
import { bayer, dither, h2, rng, vn } from "@/lib/farm/noise";
import { DOOR_H, DOOR_W, paintBarn } from "@/lib/scene/doors";
import { MAZE, clamp, makeCloud, makeRays, makeSun, mix, pack, paint, rgb } from "@/lib/scene/sky";
import { paintSky, parallax, type Tick, type View, type World } from "@/lib/scene/world";

const UP = 130;
const DOWN = 112;
const SUN = 30;
const REACH = 58;

/** `at` = jarak dari tengah lumbung */
type Crop = { at: number; kind: "corn" | "wheat"; stage: number; wet: number; ripe: number; pop: number };
type Hen = { at: number; to: number; flip: boolean; next: number; moving: boolean };

export class FarmWorld implements World {
  private w = 1;
  private f = 0;
  private sky = mkc(1, 1);
  private far = mkc(1, 1);
  private land = mkc(1, 1);
  private sun = makeSun(SUN);
  private rays: HTMLCanvasElement[] = [];
  private clouds: { img: HTMLCanvasElement; x: number; up: number; v: number }[] = [];
  private rain = makeCloud(41, 30);
  private crops: Crop[] = [];
  private hens: Hen[] = [];
  private drops: { x: number; y: number; v: number }[] = [];
  private cloud = { x: 0, y: 0, on: 0 };
  private grow = 0;

  layout(w: number, h: number) {
    this.w = w;
    this.f = Math.ceil(w * 0.82);
    const [azure, ice, milk] = [FARM.a, FARM.i, FARM.c].map(rgb);
    this.sky = paintSky(w, h + 80, [[0, milk], [18, ice], [170, azure]], 0.2);
    this.clouds = [
      { seed: 12, size: 64, x: 0.72, up: 190, v: 1.5 },
      { seed: 27, size: 44, x: 0.95, up: 128, v: 2.1 },
      { seed: 33, size: 38, x: 0.1, up: 152, v: 1.8 },
      { seed: 8, size: 52, x: 0.38, up: 226, v: 1.3 },
    ].map(({ seed, size, x, up, v }) => ({ img: makeCloud(seed, size), x: x * w, up, v }));
    this.paintFar();
    this.paintLand();
    this.crops = [];
    const r = rng(4);
    const reach = Math.ceil(w * 0.9);
    for (let at = 64, i = 0; at < reach; at += 15, i++)
      for (const s of [-1, 1]) this.crops.push({ at: s * at - (s < 0 ? 15 : 0), kind: (i + (s > 0 ? 2 : 0)) % 7 < 3 ? "corn" : "wheat", stage: 1 + Math.floor(r() * 2.5), wet: 0, ripe: 0, pop: 0 });
    this.hens = [-52, 56].map((at, i) => ({ at, to: at, flip: i === 0, next: 900 + i * 1300, moving: false }));
  }

  private paintFar() {
    const W = Math.ceil(this.w * 1.7);
    const green = rgb(FARM.G);
    const ice = rgb(FARM.i);
    const [far, near, top] = [mix(green, ice, 0.58), mix(green, ice, 0.28), mix(rgb(FARM.h), ice, 0.3)];
    this.far = paint(W, 70, (x, y) => {
      const up = 70 - y;
      const a = 12 + vn(21, x / 40, 2.5) * 20;
      if (up <= a) return a - up < 2 + dither(x, y) * 2 ? top : near;
      return up <= 24 + vn(27, x / 62, 5.5) * 40 ? far : null;
    });
  }

  private paintLand() {
    const { f } = this;
    const W = f + Math.ceil(this.w * 0.9);
    const H = UP + DOWN;
    const cv = mkc(W, H);
    const c = ctx2d(cv);
    const A = getArt();
    const soil = paint(W, DOWN, (x, y) => {
      const blade = 3 + Math.floor(vn(13, x / 2.6, 2) * 5);
      if (y < blade) return rgb(y === 0 ? (h2(4, x, 1) > 0.35 ? FARM.h : FARM.G) : y === blade - 1 ? FARM.q : y < 3 ? FARM.G : FARM.v);
      const t = y / 84 + (vn(17, x / 11, y / 6) - 0.5) * 0.34 + dither(x, y) * 0.1;
      const speck = h2(8, x * 3, y * 5);
      if (speck < 0.012) return rgb(FARM.e);
      if (speck > 0.985) return rgb(FARM.n);
      return rgb(t < 0.2 ? FARM.l : t < 0.52 ? FARM.s : t < 0.92 ? FARM.d : FARM.n);
    });
    c.drawImage(soil, 0, UP);
    const r = rng(52);
    for (let i = 0; i < W / 12; i++) {
      const X = Math.floor(r() * (W - 10));
      const Y = UP + 16 + Math.floor(r() * (DOWN - 40));
      const n = 3 + Math.floor(r() * 4);
      if (i % 4 === 0) {
        // wortel, ujungnya ke bawah
        px(c, "k", X - 1, UP + 9, 7, 3);
        for (let q = 0; q < 9; q++) {
          const half = Math.max(1, 3 - (q >> 1));
          px(c, "k", X + 2 - half, UP + 10 + q, half * 2 + 1, 1);
          if (half > 0 && q < 8) px(c, q % 3 === 1 ? "r" : "o", X + 3 - half, UP + 10 + q, Math.max(1, half * 2 - 1), 1);
        }
        px(c, "h", X, UP + 7, 2, 3);
        px(c, "v", X + 3, UP + 7, 2, 3);
        continue;
      }
      px(c, "k", X - 1, Y, n + 2, 3);
      px(c, "k", X, Y - 1, n, 5);
      px(c, "m", X, Y, n, 3);
      px(c, "M", X, Y, n - 1, 1);
      px(c, "z", X + 1, Y + 2, n - 1, 1);
    }
    const tree = (at: number, seed: number) => c.drawImage(makeTree(seed, 3), f + at, UP - 29);
    for (const [at, seed] of [[-106, 811], [-128, 402], [82, 77], [104, 811], [196, 402], [-262, 77], [262, 402]] as const) tree(at, seed);
    c.drawImage(A.house, f - 228, UP - 46);
    c.drawImage(A.house, f + 128, UP - 46);
    c.drawImage(paintBarn(), f - DOOR_W / 2, UP - DOOR_H);

    // paling bawah larut ke warna halaman
    const img = c.getImageData(0, 0, W, H);
    const u = new Uint32Array(img.data.buffer);
    const page = pack(...rgb(MAZE.night));
    for (let y = H - 30; y < H; y++) for (let x = 0; x < W; x++) if ((y - H + 31) / 29 > bayer(x, y) + 0.04) u[y * W + x] = page;
    c.putImageData(img, 0, 0);
    this.land = cv;
  }

  live(dt: number, { box, fx, gy }: View, { pointer }: Tick) {
    const over = pointer && pointer.x > box[0] + 6 && pointer.x < box[2] - 6 && pointer.y > box[1] && pointer.y < Math.min(box[3], gy + 10);
    const cl = this.cloud;
    if (over) {
      const k = cl.on > 0.05 ? Math.min(1, dt / 130) : 1;
      cl.x += (pointer.x - cl.x) * k;
      cl.y += (Math.min(pointer.y, gy - 34) - cl.y) * k;
      cl.on = Math.min(1, cl.on + dt / 160);
      if (this.drops.length < 40 && Math.random() < dt / 26) this.drops.push({ x: cl.x - 11 + Math.random() * 22, y: cl.y + 5, v: 0.1 });
    } else cl.on = Math.max(0, cl.on - dt / 220);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.v = Math.min(0.26, d.v + dt * 0.0006);
      d.y += d.v * dt;
      if (d.y < gy - 8) continue;
      this.drops.splice(i, 1);
      for (const cr of this.crops) if (Math.abs(fx + cr.at + 8 - d.x) < 9) cr.wet += 1;
    }
    this.grow += dt;
    const auto = this.grow > 1900;
    if (auto) this.grow = 0;
    const lucky = auto ? Math.floor(Math.random() * this.crops.length) : -1;
    this.crops.forEach((cr, i) => {
      cr.pop = Math.max(0, cr.pop - dt);
      if (cr.stage < 3 && (cr.wet >= 5 || i === lucky)) {
        cr.stage++;
        cr.wet = 0;
        cr.pop = 120;
      }
      if (cr.stage < 3) return;
      cr.ripe += dt;
      if (cr.ripe > 5400) Object.assign(cr, { stage: 0, ripe: 0, wet: 0 });
    });
    for (const hen of this.hens) {
      hen.next -= dt;
      if (hen.moving) {
        const d = hen.to - hen.at;
        const step = dt * 0.016;
        if (Math.abs(d) <= step) {
          hen.at = hen.to;
          hen.moving = false;
          hen.next = 700 + Math.random() * 2600;
        } else hen.at += Math.sign(d) * step;
      } else if (hen.next <= 0) {
        const home = hen.at < 0 ? -58 : 58;
        hen.to = clamp(hen.at + (Math.random() - 0.5) * 40, home - 18, home + 18);
        hen.flip = hen.to < hen.at;
        hen.moving = true;
      }
    }
  }

  draw(c: CanvasRenderingContext2D, { box, fx, gy }: View, { clock }: Tick) {
    const [x0, , x1, y1] = box;
    const A = getArt();
    const X = Math.round(fx);
    c.drawImage(this.sky, 0, gy - this.sky.height);
    if (gy < y1) {
      c.fillStyle = FARM.c;
      c.fillRect(x0, gy, x1 - x0, y1 - gy);
    }
    // sinar berputar 6 langkah per jarak baji; tiap langkah digambar sekali lalu disimpan
    const sx = X - 36 - parallax(fx, this.w, 0.12);
    const sy = gy - 122;
    const turn = Math.floor(clock / 260) % 6;
    this.rays[turn] ??= makeRays(SUN, REACH, turn / 6);
    c.drawImage(this.rays[turn], sx - REACH, sy - REACH);
    c.drawImage(this.sun, sx - SUN, sy - SUN);
    for (const cl of this.clouds) {
      const span = this.w + cl.img.width * 2;
      const at = ((((cl.x + (clock / 1000) * cl.v) % span) + span) % span) - cl.img.width;
      c.drawImage(cl.img, Math.round(at), gy - cl.up);
    }
    c.drawImage(this.far, Math.round(this.w / 2 - this.far.width / 2) + parallax(fx, this.w), gy - 70);
    c.drawImage(this.land, X - this.f, gy - UP);

    for (const cr of this.crops) {
      const at = X + cr.at;
      if (at < x0 - 16 || at > x1) continue;
      const art = A.crops[cr.stage === 0 ? "seed" : `${cr.kind}${cr.stage}`];
      c.drawImage(art.img[Math.floor(clock / 640 + cr.at * 0.07) & 1], at, gy - 21 - (cr.pop > 0 ? 2 : 0));
      if (cr.stage === 3 && cr.ripe > 4200) c.drawImage(A.S.star, at + 4, gy - 30 - Math.floor((cr.ripe - 4200) / 90));
    }
    for (const hen of this.hens) {
      const hop = hen.moving && Math.floor(clock / 110) % 2 ? -1 : 0;
      const peck = !hen.moving && Math.floor((clock + hen.at * 31) / 380) % 5 === 0 ? 1 : 0;
      c.drawImage(hen.flip ? A.SF.chicken : A.S.chicken, X + Math.round(hen.at) - 8, gy - 14 + hop + peck);
    }
    for (const d of this.drops) {
      px(c, "w", Math.round(d.x), Math.round(d.y), 1, 3);
      px(c, "W", Math.round(d.x), Math.round(d.y), 1, 1);
    }
    if (this.cloud.on > 0) {
      c.globalAlpha = Math.ceil(this.cloud.on * 4) / 4;
      c.drawImage(this.rain, Math.round(this.cloud.x - this.rain.width / 2), Math.round(this.cloud.y - 8));
      c.globalAlpha = 1;
    }
  }
}
