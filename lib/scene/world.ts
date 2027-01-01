/**
 * Satu dunia selebar layar: pemandangan pixel dengan robot dan pintu masuknya (gerbang labirin, rumah Alcyone,
 * kantor pos, lumbung), dipakai ajakan di akhir halaman. Landing memakai panorama.ts.
 *
 * Semua ukuran dalam piksel dunia; canvas diperbesar CSS tanpa smoothing (--s di globals.css).
 */
import { ctx2d, mkc } from "@/lib/farm/art";
import { bayer, dither } from "@/lib/farm/noise";
import { mix, paint, type Rgb } from "@/lib/scene/sky";

export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Point = { x: number; y: number };

export type View = {
  /** seluruh gambar */
  box: Box;
  /** tempat robot di layar: tengah badannya, dan garis tanah yang dipijaknya */
  fx: number;
  gy: number;
  /** kotak teks di layar: bintang tidak digambar di belakangnya, supaya tidak terbaca sebagai tanda baca */
  calm?: Box;
};

export type Tick = {
  /** jam bersama, ms */
  clock: number;
  /** kursor di layar, null bila di luar atau layar sentuh */
  pointer: Point | null;
};

export interface World {
  /** Ukuran panggung berubah: lukis ulang semua yang diam. */
  layout(w: number, h: number): void;
  /** Memajukan isinya (tanaman, hujan, surat) sekali per frame. */
  live(dt: number, view: View, tick: Tick): void;
  draw(c: CanvasRenderingContext2D, view: View, tick: Tick): void;
}

/** tebal satu anak tangga dither di tepi atas, dan jumlahnya */
const STEP = 2;
const STEPS = 10;

/** 17 pola Bayer 4×4 (0..16 piksel terisi), untuk menghapus atau menyisakan piksel bertahap. */
export function bayerPatterns(ctx: CanvasRenderingContext2D) {
  return Array.from({ length: 17 }, (_, level) => {
    const c = mkc(4, 4);
    const x = ctx2d(c);
    for (let i = 0; i < 16; i++) if (bayer(i & 3, i >> 2) * 16 < level) x.fillRect(i & 3, i >> 2, 1, 1);
    return ctx.createPattern(c, "repeat")!;
  });
}

/** Menggambar satu dunia; tepi atasnya larut ke warna halaman. */
export class Stage {
  private patterns: CanvasPattern[];

  constructor(private ctx: CanvasRenderingContext2D) {
    this.patterns = bayerPatterns(ctx);
  }

  draw(world: World, view: View, dt: number, tick: Tick) {
    const { ctx: c } = this;
    const [, , w, h] = view.box;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, w, h);
    if (dt > 0) world.live(dt, view, tick);
    world.draw(c, view, tick);
    c.save();
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < STEPS; i++) {
      c.fillStyle = this.patterns[16 - Math.round(((i + 1) / (STEPS + 1)) * 16)];
      c.fillRect(0, i * STEP, w, STEP);
    }
    c.restore();
  }
}

/* ── alat bersama ──────────────────────────────────────────────────────── */

/** Langit bertingkat, diukur dari garis tanah ke atas: [jarak, warna] dari bawah. Tepinya di-dither. */
export function paintSky(w: number, h: number, bands: [number, Rgb][], soft = 0.16) {
  return paint(w, h, (x, y) => {
    const up = h - y;
    const d = up * (1 + dither(x, y) * soft) + dither(x, y) * 9;
    let color = bands[0][1];
    for (const [from, c] of bands) if (d >= from) color = c;
    return color;
  });
}

/** Lapisan jauh bergeser setengah kecepatan, supaya dunia terasa dalam saat jendelanya digeser. */
export const parallax = (fx: number, w: number, k = 0.5) => Math.round((fx - w / 2) * k);

export const shade = (c: Rgb, k: number, to: Rgb): Rgb => mix(c, to, k);

/** Bayangan gelap sebuah sprite, untuk objek hidup di sisi malam. */
export function tinted(src: HTMLCanvasElement, k: number, color: string) {
  const c = mkc(src.width, src.height);
  const x = ctx2d(c);
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = "source-atop";
  x.globalAlpha = k;
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}
