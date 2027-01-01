/** Dunia Mail AI: senja di depan kantor pos. Robotnya melempar surat ke kotak merah, suratnya pulang lewat tabung. */
import { ctx2d, getArt, mkc } from "@/lib/farm/art";
import { bayer, h2, rng } from "@/lib/farm/noise";
import { getMailArt } from "@/lib/mail/art";
import { K, box as rect } from "@/lib/mail/palette";
import { PILLAR, drawClockHands, drawPostWindows, drawToss } from "@/lib/scene/door-life";
import { DOOR_H, DOOR_W, POST_WINDOWS, paintPillarBox, paintPostOffice } from "@/lib/scene/doors";
import { MAZE, makeCloud, makeSun, pack, paint, rgb } from "@/lib/scene/sky";
import { paintSky, parallax, tinted, type Tick, type View, type World } from "@/lib/scene/world";

const UP = 130;
const DOWN = 112;
const SUN = 50;
/** tabung bawah tanah: kedalaman dari garis tanah */
const PIPE = 40;
/** jarak antar lemparan surat ke kotak merah, ms */
const TOSS = 2600;
/** surat kecil di dalam tabung, jarak dan kecepatannya */
const CAPSULE = { gap: 92, speed: 0.07 };

export class MailWorld implements World {
  private w = 1;
  private f = 0;
  private sky = mkc(1, 1);
  private far = mkc(1, 1);
  private land = mkc(1, 1);
  private sun = makeSun(SUN);
  private clouds: { img: HTMLCanvasElement; x: number; up: number; v: number }[] = [];
  /** sisa waktu menyala tiap jendela kantor pos, ms */
  private lit: number[] = POST_WINDOWS.map((_, i) => (i === 1 ? 1e9 : 0));

  layout(w: number, h: number) {
    this.w = w;
    this.f = Math.ceil(w * 0.82);
    const bands = ["#ffe28a", "#ffb627", "#f08a3c", "#c2553f", "#7d4160", "#4a3a66", "#2c2748", "#1a1930"].map(rgb);
    this.sky = paintSky(w, h + 80, [0, 20, 42, 68, 96, 124, 156, 220].map((from, i) => [from, bands[i]]));
    this.clouds = [
      { seed: 12, size: 58, x: 0.2, up: 98, v: 1.2 },
      { seed: 33, size: 40, x: 0.66, up: 80, v: 1.6 },
      { seed: 27, size: 46, x: 0.92, up: 104, v: 0.9 },
    ].map(({ seed, size, x, up, v }) => ({ img: tinted(makeCloud(seed, size), 0.72, "#7d4160"), x: x * w, up, v }));
    this.paintFar();
    this.paintLand();
  }

  /** Atap-atap kota di kejauhan, sebagian jendelanya sudah menyala. */
  private paintFar() {
    const W = Math.ceil(this.w * 1.7);
    const [near, nearTop, back, glow] = ["#5b3f66", "#7d5578", "#8a4a5c", "#ffd27a"].map(rgb);
    const roof = (x: number, seed: number, unit: number, lo: number, hi: number) => {
      const b = Math.floor(x / unit);
      const t = (x % unit) / unit;
      const gable = h2(seed, b, 8) > 0.5 ? (0.5 - Math.abs(t - 0.5)) * 14 : 0;
      return Math.floor(lo + h2(seed, b, 3) * (hi - lo) + gable);
    };
    this.far = paint(W, 80, (x, y) => {
      const up = 80 - y;
      const a = roof(x, 11, 26, 18, 44);
      if (up <= a) {
        if (a - up < 1) return nearTop;
        const wx = x % 26;
        return wx % 7 > 2 && wx % 7 < 5 && up % 9 > 3 && up % 9 < 7 && up < a - 6 && h2(6, Math.floor(x / 7), Math.floor(up / 9)) > 0.62 ? glow : near;
      }
      return up <= roof(x + 13, 5, 38, 34, 68) ? back : null;
    });
  }

  private paintLand() {
    const { f } = this;
    const W = f + Math.ceil(this.w * 0.9);
    const H = UP + DOWN;
    const cv = mkc(W, H);
    const c = ctx2d(cv);
    const A = getArt();
    const art = getMailArt();
    const [kerb, kerbLo, a, b, joint, d1, d2, dj] = ["#d2be97", "#a8916b", "#8b7c86", "#786a78", "#544a5c", "#463a4c", "#3d3344", "#2e2735"].map(rgb);
    const street = paint(W, DOWN, (x, y) => {
      if (y < 4) return y === 0 ? kerb : y === 3 ? joint : x % 24 === 0 ? kerbLo : y === 2 ? kerbLo : kerb;
      if (y < 22) {
        // batu jalan
        const row = Math.floor((y - 4) / 6);
        const q = (x + (row % 2) * 5) % 10;
        if ((y - 4) % 6 === 5 || q === 9) return joint;
        return h2(3, Math.floor((x + (row % 2) * 5) / 10), row) > 0.5 ? a : b;
      }
      // bawah jalan: bata gelap
      const row = Math.floor(y / 6);
      const q = x + (row % 2) * 8;
      if (y % 6 === 5 || q % 16 === 15) return dj;
      return h2(12, Math.floor(q / 16), row) > 0.55 ? d1 : d2;
    });
    c.drawImage(street, 0, UP);

    // tabung surat di bawah jalan, dan pipa tegak dari dalam gedung
    const pipe = (x: number, y: number, w: number, h: number, flat: boolean) => {
      rect(c, K.ink, x, y, w, h);
      rect(c, "#6f8a94", x + (flat ? 0 : 1), y + (flat ? 1 : 0), flat ? w : w - 2, flat ? h - 2 : h);
      rect(c, "#a9cdd0", x + (flat ? 0 : 2), y + (flat ? 2 : 0), flat ? w : 1, flat ? 1 : h);
    };
    pipe(0, UP + PIPE, W, 13, true);
    for (const at of [-62, 0, 62]) pipe(f + at - 6, UP + 4, 13, PIPE - 3, false);
    for (let x = f % 46; x < W; x += 46) {
      rect(c, K.ink, x, UP + PIPE - 2, 5, 17);
      rect(c, K.steel, x + 1, UP + PIPE - 1, 3, 15);
      rect(c, K.steelHi, x + 1, UP + PIPE - 1, 1, 15);
    }

    // rumah-rumah di kiri kanan, lalu kantor posnya
    const r = rng(8);
    // layar HP tegak: sisi kiri dikosongkan, di sana teksnya berada
    const upright = this.w < 280;
    for (const s of [-1, 1])
      for (let at = upright && s < 0 ? this.w : 84; at < this.w; ) {
        const bw = 44 + Math.floor(r() * 22);
        // rumah pertama rendah: di HP teksnya berada di langit di atasnya
        const bh = at === 84 ? 44 : 52 + Math.floor(r() * 30);
        this.house(c, s > 0 ? f + at : f - at - bw, bw, bh, Math.floor(r() * 90));
        at += bw + (r() > 0.55 ? 26 : 2);
      }
    c.drawImage(paintPostOffice(), f - DOOR_W / 2, UP - DOOR_H);
    for (const at of [-88, 84, -210, 204]) c.drawImage(A.lamp, f + at - 8, UP - 22);
    c.drawImage(art.sacks, f - 82, UP - 26);
    c.drawImage(paintPillarBox(), f + PILLAR - 10, UP - 37);

    // paling bawah larut ke warna halaman
    const img = c.getImageData(0, 0, W, H);
    const u = new Uint32Array(img.data.buffer);
    const page = pack(...rgb(MAZE.night));
    for (let y = H - 30; y < H; y++) for (let x = 0; x < W; x++) if ((y - H + 31) / 29 > bayer(x, y) + 0.04) u[y * W + x] = page;
    c.putImageData(img, 0, 0);
    this.land = cv;
  }

  /** Rumah deret: dinding plester, atap genting, beberapa jendela menyala. */
  private house(c: CanvasRenderingContext2D, x: number, w: number, h: number, seed: number) {
    const [wall, lo] = [["#8a5a52", "#6e4742"], ["#5f5072", "#4d4060"], ["#7d5148", "#65403a"], ["#56567a", "#454566"]][seed % 4];
    const y = UP - h;
    rect(c, K.ink, x, y, w, h);
    rect(c, wall, x + 1, y + 1, w - 2, h - 1);
    rect(c, lo, x + w - 5, y + 1, 4, h - 1);
    rect(c, K.ink, x - 3, y - 10, w + 6, 12);
    for (let q = 0; q < 10; q++) for (let p = 1; p < w + 5; p++) rect(c, q === 0 ? "#6a6895" : (p + (q >> 1) * 3) % 6 === 0 || q % 3 === 2 ? "#353454" : "#4a4a70", x - 3 + p, y - 9 + q, 1, 1);
    for (let wy = y + 9; wy < UP - 20; wy += 19)
      for (let wx = x + 7; wx < x + w - 12; wx += 15) {
        const on = h2(seed, wx, wy) > 0.48;
        rect(c, K.ink, wx - 1, wy - 1, 10, 13);
        rect(c, on ? "#ffd27a" : "#4a4a70", wx, wy, 8, 11);
        rect(c, on ? "#fff4d6" : "#6a6895", wx, wy, 8, 1);
        rect(c, K.ink, wx + 4, wy, 1, 11);
      }
  }

  live(dt: number, { fx, gy }: View, { pointer }: Tick) {
    POST_WINDOWS.forEach(([x, y, w, h], i) => {
      this.lit[i] = Math.max(0, this.lit[i] - dt);
      if (!pointer) return;
      const dx = pointer.x - (fx - DOOR_W / 2 + x + w / 2);
      const dy = pointer.y - (gy - DOOR_H + y + h / 2);
      if (Math.abs(dx) < w && Math.abs(dy) < h) this.lit[i] = Math.max(this.lit[i], 2400);
    });
  }

  draw(c: CanvasRenderingContext2D, { box, fx, gy }: View, { clock }: Tick) {
    const [x0, , x1, y1] = box;
    const X = Math.round(fx);
    c.drawImage(this.sky, 0, gy - this.sky.height);
    if (gy < y1) {
      c.fillStyle = "#ffe28a";
      c.fillRect(x0, gy, x1 - x0, y1 - gy);
    }
    c.drawImage(this.sun, X - SUN - parallax(fx, this.w, 0.12), gy - 92 - SUN);
    for (const cl of this.clouds) {
      const span = this.w + cl.img.width * 2;
      const at = ((((cl.x + (clock / 1000) * cl.v) % span) + span) % span) - cl.img.width;
      c.drawImage(cl.img, Math.round(at), gy - cl.up);
    }
    c.drawImage(this.far, Math.round(this.w / 2 - this.far.width / 2) + parallax(fx, this.w), gy - 80);
    c.drawImage(this.land, X - this.f, gy - UP);

    drawPostWindows(c, X, gy, this.lit);
    drawClockHands(c, X, gy);

    // surat-surat kecil melesat di dalam tabung
    const run = (clock * CAPSULE.speed) % CAPSULE.gap;
    for (let at = X - Math.ceil((X - x0) / CAPSULE.gap + 1) * CAPSULE.gap + run; at < x1 + 12; at += CAPSULE.gap) {
      const q = Math.round(at);
      rect(c, K.ink, q, gy + PIPE + 3, 11, 7);
      rect(c, K.paper, q + 1, gy + PIPE + 4, 9, 5);
      rect(c, K.red, q + 7, gy + PIPE + 5, 2, 2);
      rect(c, K.crease, q + 2, gy + PIPE + 6, 3, 1);
      rect(c, "#c8e3e4", q - 5, gy + PIPE + 6, 4, 1);
    }
    drawToss(c, X, gy, clock, TOSS);
  }
}
