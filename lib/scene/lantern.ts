/**
 * Cahaya lentera di malam hari. Satu gambar tanah dilukis dalam tiga tingkat terang (bulan, remang,
 * lentera); tiap piksel memilih tingkatnya dari sumber cahaya terdekat, dengan batas di-dither.
 */
import { ctx2d, mkc } from "@/lib/farm/art";
import { bayer } from "@/lib/farm/noise";
import { clamp, pack } from "@/lib/scene/sky";

export type Glow = { x: number; y: number; r: number; power?: number };

export class Lantern {
  private w: number;
  private h: number;
  private tones: [Uint32Array, Uint32Array, Uint32Array];
  private light: Float32Array;
  private img: ImageData | null = null;
  private out = new Uint32Array(0);
  private cv = mkc(1, 1);
  private c2d = ctx2d(this.cv);

  /** `gy` = baris garis tanah di gambar: di bawahnya cahaya bulan makin hilang. */
  constructor(land: HTMLCanvasElement, gy: number) {
    const w = (this.w = land.width);
    const h = (this.h = land.height);
    const src = new Uint32Array(ctx2d(land).getImageData(0, 0, w, h).data.buffer);
    this.tones = [new Uint32Array(w * h), new Uint32Array(w * h), new Uint32Array(w * h)];
    this.light = new Float32Array(w * h);
    const [dark, dim, lit] = this.tones;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v >>> 24 === 0) continue;
      const r = v & 255;
      const g = (v >> 8) & 255;
      const b = (v >> 16) & 255;
      const below = ((i / w) | 0) - gy;
      const moon = below < 3 ? 1 : clamp(1 - below / 26, 0.42, 1);
      dark[i] = pack((r * 0.2 + 8) * moon + 4, (g * 0.23 + 10) * moon + 4, (b * 0.36 + 20) * moon + 5);
      dim[i] = pack(r * 0.5 + 12, g * 0.42 + 10, b * 0.42 + 18);
      lit[i] = pack(r * 0.98 + 18, g * 0.86 + 8, b * 0.62);
    }
  }

  /** Gambar potongan [sx, sy, sw, sh] dari tanah ke (dx, dy), diterangi `glows` (koordinat gambar tanah). */
  draw(c: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, glows: Glow[]) {
    const { w, light } = this;
    const x0 = Math.max(0, sx);
    const y0 = Math.max(0, sy);
    const x1 = Math.min(w, sx + sw);
    const y1 = Math.min(this.h, sy + sh);
    const W = x1 - x0;
    const H = y1 - y0;
    if (W <= 0 || H <= 0) return;
    for (let y = y0; y < y1; y++) light.fill(0, y * w + x0, y * w + x1);
    for (const { x, y, r, power = 1 } of glows) {
      const a = Math.max(x0, Math.floor(x - r));
      const b = Math.min(x1 - 1, Math.ceil(x + r));
      for (let q = Math.max(y0, Math.floor(y - r)); q <= Math.min(y1 - 1, Math.ceil(y + r)); q++)
        for (let p = a; p <= b; p++) {
          const d = ((p - x) * (p - x) + (q - y) * (q - y)) / (r * r);
          if (d >= 1) continue;
          const v = (1 - d) * power;
          const i = q * w + p;
          if (v > light[i]) light[i] = v;
        }
    }
    if (!this.img || this.img.width !== W || this.img.height !== H) {
      // ukuran jendela berubah terus saat garisnya bergeser: canvas hanya membesar, tidak dibuat ulang
      this.img = new ImageData(W, H);
      this.out = new Uint32Array(this.img.data.buffer);
      if (this.cv.width < W) this.cv.width = W;
      if (this.cv.height < H) this.cv.height = H;
    }
    const [dark, dim, lit] = this.tones;
    const out = this.out;
    for (let q = 0, o = 0; q < H; q++)
      for (let p = 0, i = (y0 + q) * w + x0; p < W; p++, o++, i++) {
        const v = light[i];
        if (v === 0) out[o] = dark[i];
        else {
          const t = v + bayer(x0 + p, y0 + q) * 0.34 - 0.17;
          out[o] = t > 0.56 ? lit[i] : t > 0.2 ? dim[i] : dark[i];
        }
      }
    this.c2d.putImageData(this.img, 0, 0);
    c.drawImage(this.cv, 0, 0, W, H, dx + x0 - sx, dy + y0 - sy, W, H);
  }
}
