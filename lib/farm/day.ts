/**
 * Satu hari di kebun untuk cerita di halaman Farm: langit, matahari, bulan, ladang, dan robot petani.
 * Semuanya fungsi murni dari `p` (0 pagi, 1 malam), jadi menggulir balik memutar harinya mundur.
 * Hanya gerak kecil (goyangan tanaman, kedip, tetes air, bintang) yang memakai jam.
 */
import { P as FARM, ctx2d, getArt, mkc, px } from "@/lib/farm/art";
import { drawRobot, makeTree } from "@/lib/farm/draw";
import { bayer, dither, h2, rng, vn } from "@/lib/farm/noise";
import { MAZE, clamp, makeAura, makeCloud, makeMoon, makeRays, makeSun, mix, pack, paint, rgb, type Rgb } from "@/lib/scene/sky";

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

/** Lima warna langit dari atas ke cakrawala, per saat dalam hari. */
const SKY: [at: number, colors: Rgb[]][] = (
  [
    [0, [FARM.a, FARM.i, FARM.c, MAZE.butter, FARM.y]],
    [0.24, [FARM.a, FARM.i, FARM.i, FARM.i, FARM.c]],
    [0.46, [FARM.a, FARM.i, FARM.i, FARM.i, FARM.c]],
    [0.66, [FARM.i, FARM.c, MAZE.butter, MAZE.amber, FARM.o]],
    [0.77, [MAZE.wall, MAZE.steel, "#c2553f", FARM.o, MAZE.butter]],
    [0.87, [MAZE.night, MAZE.panel, MAZE.panel2, MAZE.wall, MAZE.steel]],
    [1, [MAZE.night, MAZE.night, MAZE.panel, MAZE.panel2, MAZE.wall]],
  ] as [number, string[]][]
).map(([at, c]) => [at, c.map(rgb)]);

const skyAt = (p: number) => {
  const i = Math.max(1, SKY.findIndex(([at]) => at >= p));
  const [a, from] = SKY[i - 1];
  const [b, to] = SKY[i];
  const k = clamp((p - a) / (b - a), 0, 1);
  return from.map((c, j) => mix(c, to[j], k));
};

const ICE = rgb(FARM.i);
const NIGHT = "#0f1830";
/** tanaman dipanen saat robot lewat di sore hari */
const HARVEST_FROM = 0.56;
/** robot sampai di pintu rumah, lalu masuk */
const HOME_AT = 0.84;
const INSIDE = 0.87;
const CROP = 15;
/** lebar dunia terkecil: layar sempit melihat sebagian, dan kameranya mengikuti robot */
const MIN_W = 288;

type Star = { x: number; y: number; big: boolean; at: number; beat: number };

export class FarmDay {
  private sky = mkc(4, 1);
  private skyFor = -1;
  private hills: HTMLCanvasElement;
  private land: HTMLCanvasElement;
  private front: HTMLCanvasElement;
  private sun: HTMLCanvasElement;
  private moon: HTMLCanvasElement;
  private rays: HTMLCanvasElement[] = [];
  private aura = makeAura(26);
  private clouds: { img: HTMLCanvasElement; x: number; y: number; v: number }[];
  private stars: Star[] = [];
  private W: number;
  private gy: number;
  private R: number;
  private house: number;
  private crops: number;

  /** `soil` = tebal tanah di bawah garis rumput */
  constructor(
    private w: number,
    private h: number,
    soil: number,
  ) {
    const W = (this.W = Math.max(w, MIN_W));
    const gy = (this.gy = h - soil);
    const R = (this.R = clamp(Math.round(Math.min(w * 0.11, gy * 0.15)), 15, 26));
    this.house = W - 74;
    this.crops = Math.floor((this.house + 2 - 34) / CROP);
    this.sky.height = h;
    this.sun = makeSun(R);
    this.moon = makeMoon(R);

    const green = rgb(FARM.G);
    const far = mix(green, ICE, 0.58);
    const near = mix(green, ICE, 0.28);
    const top = mix(rgb(FARM.h), ICE, 0.3);
    // bukit: lebih lebar dari dunia karena bergeser lebih pelan dari kamera
    this.hills = paint(W, 52, (x, y) => {
      const up = 52 - y;
      const a = 9 + vn(21, x / 34, 2.5) * 16;
      if (up <= a) return a - up < 2 + dither(x, y) * 2 ? top : near;
      return up <= 16 + vn(27, x / 52, 5.5) * 30 ? far : null;
    });

    this.land = paint(W, h, (x, y) => {
      const d = y - gy;
      if (d < 0) return null;
      const blade = 3 + Math.floor(vn(13, x / 2.6, 2) * 4);
      if (d < blade) return rgb(d === 0 ? (h2(4, x, 1) > 0.35 ? FARM.h : FARM.G) : d === blade - 1 ? FARM.q : d < 3 ? FARM.G : FARM.v);
      const speck = h2(8, x * 3, y * 5);
      if (speck > 0.985) return rgb(FARM.n);
      const t = d / 26 + (vn(17, x / 11, y / 6) - 0.5) * 0.3 + dither(x, y) * 0.16;
      return rgb(t < 0.3 ? FARM.l : t < 0.85 ? FARM.s : FARM.d);
    });
    const c = ctx2d(this.land);
    const A = getArt();
    const tree = (x: number, seed: number) => c.drawImage(makeTree(seed, 3), Math.round(x), gy - 29);
    tree(2, 402);
    if (W > 330) c.drawImage(A.barn, Math.round(W * 0.34), gy - 46);
    if (W > 400) tree(W * 0.34 + 66, 811);
    tree(this.house - 22, 77);
    c.drawImage(A.house, this.house, gy - 46);
    c.drawImage(A.lamp, this.house + 60, gy - 22);
    // salinan kerja: diwarnai ulang sesuai jam setiap kali digambar
    this.front = mkc(w, h);

    this.clouds = [
      { seed: 12, size: 58, x: 0.1, y: 0.16, v: 1.6 },
      { seed: 27, size: 40, x: 0.56, y: 0.08, v: 2.2 },
      { seed: 33, size: 34, x: 0.84, y: 0.3, v: 1.9 },
    ].map((k) => ({ img: makeCloud(k.seed, k.size), x: k.x * w, y: Math.round(k.y * gy), v: k.v }));
    const r = rng(19);
    for (let i = 0; i < (w * gy) / 560; i++) {
      const roll = r();
      this.stars.push({ x: Math.floor(r() * w), y: Math.floor(r() * (gy - 30)), big: roll > 0.92, at: 0.79 + r() * 0.12, beat: r() * 40 });
    }
  }

  private door() {
    return this.house + 24;
  }

  /** Tempat robot di dunia. */
  robotX(p: number) {
    return 14 + (this.door() - 14) * clamp(p / HOME_AT, 0, 1);
  }

  /** `walk` -1 mundur, 1 maju, 0 berdiri (bekerja di tanaman terdekat). */
  draw(ctx: CanvasRenderingContext2D, p: number, clock: number, walk: -1 | 0 | 1) {
    const { w, h, W, gy, R } = this;
    const A = getArt();
    const dark = smooth(0.74, 0.9, p);
    const warm = smooth(0.54, 0.7, p) * (1 - dark);
    ctx.imageSmoothingEnabled = false;

    this.paintSky(p);
    for (let x = 0; x < w; x += 4) ctx.drawImage(this.sky, x, 0);

    for (const s of this.stars) {
      if (p < s.at || Math.floor(clock / 180 + s.beat) % 40 < 2) continue;
      ctx.fillStyle = s.big ? MAZE.butter : MAZE.sand;
      ctx.fillRect(s.x, s.y, 1, 1);
      if (!s.big) continue;
      ctx.fillRect(s.x - 1, s.y, 3, 1);
      ctx.fillRect(s.x, s.y - 1, 1, 3);
    }

    // matahari dari cakrawala kiri ke kanan, bulan menyusul dari belakang rumah
    const u = 0.1 + (p / 0.82) * 0.94;
    if (u < 1.1) {
      const X = Math.round(w * (0.08 + u * 0.84));
      const Y = Math.round(gy + R * 0.5 - Math.sin(Math.min(1, u) * Math.PI) * gy * 0.74 + Math.max(0, u - 1) * gy);
      const reach = Math.round(R * 1.75);
      const turn = Math.floor(clock / 260) % 6;
      this.rays[turn] ??= makeRays(R, reach, turn / 6);
      ctx.drawImage(this.rays[turn], X - reach, Y - reach);
      ctx.drawImage(this.sun, X - R, Y - R);
    }
    const m = smooth(0.8, 1, p);
    if (m > 0) ctx.drawImage(this.moon, Math.round(w * 0.72) - R, Math.round(gy + R * 0.6 - m * (gy * 0.72)) - R);

    const clear = Math.ceil((1 - dark) * 4) / 4;
    if (clear > 0) {
      ctx.globalAlpha = clear;
      for (const cl of this.clouds) {
        const span = w + cl.img.width * 2;
        const X = ((cl.x + (clock / 1000) * cl.v + p * w * 0.25) % span) - cl.img.width;
        ctx.drawImage(cl.img, Math.round(X), cl.y);
      }
      ctx.globalAlpha = 1;
    }

    /* tanah, di kanvas sendiri supaya cahayanya bisa diubah sekaligus */
    const rx = this.robotX(p);
    const cam = Math.round(clamp(rx - w * 0.42, 0, W - w));
    const c = ctx2d(this.front);
    c.clearRect(0, 0, w, h);
    c.drawImage(this.hills, -Math.round(cam * 0.5), gy - 52);
    c.drawImage(this.land, -cam, 0);
    for (let i = 0; i < this.crops; i++) {
      const x = 34 + i * CROP;
      const X = x - cam;
      if (X < -16 || X > w) continue;
      const when = 0.02 + (i / this.crops) * 0.16;
      let stage = Math.floor(clamp((p - when) / 0.1, 0, 3));
      // robot lewat di atasnya setelah sore dimulai: sudah dipanen, tinggal bibit baru
      const passed = HOME_AT * clamp((x + 4 - 14) / (this.door() - 14), 0, 1);
      const picked = passed > HARVEST_FROM && p > passed;
      if (picked) stage = 0;
      const art = A.crops[stage === 0 ? "seed" : `${i % 7 < 4 ? "wheat" : "corn"}${stage}`];
      c.drawImage(art.img[Math.floor(clock / 640 + x * 0.07) % 2], X, gy - 21);
      if (picked && p - passed < 0.035) c.drawImage(A.S.star, X + 4, gy - 26 - Math.round((p - passed) * 300));
    }
    if (p < INSIDE) {
      // berdiri = bekerja menghadap tanaman; malam hari menghadap kita di depan pintu
      const busy = walk === 0 && p < HOME_AT && p < HARVEST_FROM && p > 0.02;
      drawRobot(c, A, rx - cam, gy - 12, walk ? (walk > 0 ? "right" : "left") : busy ? "up" : "down", walk !== 0, clock, clock);
      if (busy)
        for (let i = 0; i < 4; i++) {
          const q = (clock / 620 + i * 0.25) % 1;
          px(c, "W", Math.round(rx - cam) + 3 + i * 3, gy - 24 + Math.floor(q * 11), 1, 2);
        }
    }

    if (warm > 0 || dark > 0) {
      c.globalCompositeOperation = "source-atop";
      c.globalAlpha = warm * 0.2;
      c.fillStyle = FARM.o;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = dark * 0.74;
      c.fillStyle = NIGHT;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
    ctx.drawImage(this.front, 0, 0);

    if (dark > 0.5) this.lights(ctx, cam, p, clock);
    // malam: tanah paling bawah larut ke warna halaman, menyambung ke ajakan berikutnya
    if (dark > 0) {
      ctx.fillStyle = MAZE.night;
      for (let y = Math.max(gy + 6, h - 18); y < h; y++) {
        const k = ((y - h + 18) / 17) * dark;
        for (let x = 0; x < 4; x++) if (k > bayer(x, y)) for (let q = x; q < w; q += 4) ctx.fillRect(q, y, 1, 1);
      }
    }
  }

  private paintSky(p: number) {
    // gulir kecil tidak mengubah warnanya: cukup 400 langkah sehari
    const step = Math.round(p * 400);
    if (step === this.skyFor) return;
    this.skyFor = step;
    const colors = skyAt(step / 400);
    const { h, gy } = this;
    const c = ctx2d(this.sky);
    const img = c.createImageData(4, h);
    const u = new Uint32Array(img.data.buffer);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < 4; x++) {
        const k = colors[clamp(Math.round((y / gy) * 4.3 - 0.2 + dither(x, y) * 0.9), 0, 4)];
        u[y * 4 + x] = pack(k[0], k[1], k[2]);
      }
    c.putImageData(img, 0, 0);
  }

  /** Jendela rumah dan lampunya menyala, dan huruf z naik dari atap setelah robot masuk. */
  private lights(c: CanvasRenderingContext2D, cam: number, p: number, clock: number) {
    const X = this.house - cam;
    const { gy } = this;
    const a = this.aura;
    c.drawImage(a, X + 68 - (a.width >> 1), gy - 17 - (a.height >> 1));
    px(c, "y", X + 66, gy - 19, 4, 5);
    px(c, "c", X + 67, gy - 18, 2, 2);
    for (const dx of [8, 51]) {
      px(c, "y", X + dx, gy - 13, 6, 5);
      px(c, "c", X + dx, gy - 13, 3, 1);
      px(c, "o", X + dx + 3, gy - 13, 1, 5);
    }
    if (p < INSIDE) return;
    for (let i = 0; i < 3; i++) {
      const q = (clock / 2700 + i / 3) % 1;
      if (q > 0.8) continue;
      const x = X + 32 + Math.round(q * 12);
      const y = gy - 50 - Math.round(q * 22);
      px(c, "c", x, y, 4, 1);
      px(c, "c", x + 2, y + 1, 1, 1);
      px(c, "c", x + 1, y + 2, 1, 1);
      px(c, "c", x, y + 3, 4, 1);
    }
  }
}
