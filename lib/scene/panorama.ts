/**
 * Pemandangan landing: satu langit dan satu garis tanah untuk semua robot. Tiap robot punya jamnya sendiri
 * (ORDER: tengah malam, jam tidur, senja, siang); memilih robot memutar jam ke sana, dan hanya bangunan
 * robot itu yang muncul dari tanah.
 *
 * Langit, bukit, dan tanahnya gambar berindeks: tiap piksel menyimpan nomor warna, dan yang berubah saat
 * jam bergeser hanya paletnya. Semua ukuran dalam piksel dunia; canvas diperbesar CSS tanpa smoothing.
 */
import { paintCluster, placeCluster, type ClusterStar } from "@/lib/alcyone/pleiades";
import { ctx2d, mkc } from "@/lib/farm/art";
import { dither, h2, rng, vn } from "@/lib/farm/noise";
import type { Kit } from "@/lib/kit/kit";
import { PILLAR, drawClockHands, drawGateFire, drawPostWindows, drawToss, gateGlows } from "@/lib/scene/door-life";
import { DOOR_H, GATE_H, GATE_W, NAP_H, NAP_STAR, NAP_W, paintBarn, paintGate, paintNapHouse, paintPillarBox, paintPostOffice } from "@/lib/scene/doors";
import { Lantern } from "@/lib/scene/lantern";
import { MAZE, clamp, makeCloud, makeMoon, makeSun, mix, pack, rgb, type Rgb } from "@/lib/scene/sky";
import { bayerPatterns, type Box, type Point } from "@/lib/scene/world";
import { ORDER, type Project } from "@/lib/site/robots";

/** 8 warna langit dari garis tanah ke atas, bukit jauh + tepinya, bukit dekat + tepinya, lalu tanah: garis, kulit, isi, dasar, kerikil */
const HOURS: Record<Project, Rgb[]> = {
  maze: [
    "#1f2740", "#1a2034", "#161b2b", "#131723", "#10141d", "#0e1118", "#0d0f14", "#0d0f14",
    "#161c31", "#202a49", "#101422", "#1b2340", "#47547a", "#252e48", "#171c29", "#0f1219", "#2b3347",
  ].map(rgb),
  alcyone: [
    "#33499c", "#293c86", "#21316f", "#1a275a", "#151f49", "#111939", "#0f142b", "#0d1120",
    "#1e2d68", "#2f4492", "#16204c", "#263576", "#6f86cc", "#2b3c7c", "#1a2554", "#121a3c", "#33427e",
  ].map(rgb),
  mail: [
    "#ffe28a", "#ffb627", "#f08a3c", "#c2553f", "#7d4160", "#4a3a66", "#2c2748", "#1a1930",
    "#8a4a5c", "#b3655f", "#5b3f66", "#7d5578", "#e8d3a8", "#8b7c86", "#4b3f52", "#352c40", "#6a5a6c",
  ].map(rgb),
  farm: [
    "#fff4d6", "#e9f6ea", "#d6f0f7", "#c7ecff", "#b9e6fb", "#abdff8", "#9dd8f5", "#8fd0f2",
    "#b7dfbb", "#cdebc4", "#8cc46c", "#b3dc84", "#c3e67f", "#6cae47", "#7f5136", "#5f3c29", "#a87449",
  ].map(rgb),
};
/** jarak tiap warna langit dari garis tanah, untuk langit setinggi SKY */
const STOPS = [0, 12, 30, 54, 84, 118, 156, 204];
const SKY = 240;
const [FAR, NEAR, LINE] = [8, 10, 12];
const CLEAR = 255;
const LAST = ORDER.length - 1;

/** tinggi bukit tertinggi */
const HILLS = 64;
/** jarak antar surat yang dilempar robot pos, ms */
const TOSS = 4800;

export type Place = {
  w: number;
  h: number;
  /** garis tanah */
  gy: number;
  /** tengah tiap robot saat terpilih, seurut ORDER */
  spots: number[];
  /** layar tegak: benda langit diletakkan di samping bangunan, bukan di langit kosong */
  upright: boolean;
};

type Star = { x: number; y: number; rank: number; hue: string; beat: number };

const ease = (t: number) => t * t * (3 - 2 * t);
/** 0..1, seberapa dekat jam `hour` dengan jam robot ke-i */
const near = (hour: number, i: number) => clamp(1 - Math.abs(hour - i) * 1.5, 0, 1);

export class Panorama {
  private place!: Place;
  private sky = mkc(1, 1);
  private land = mkc(1, 1);
  private skyIndex = new Uint8Array(0);
  private landIndex = new Uint8Array(0);
  private painted = -1;
  private stars: Star[] = [];
  private cluster: ClusterStar[] = [];
  private clouds: { img: HTMLCanvasElement; x: number; y: number; v: number }[] = [];
  private sun = mkc(1, 1);
  private moon = mkc(1, 1);
  private patterns: CanvasPattern[];

  private gate: Lantern;
  private nap = paintNapHouse();
  private post = mkc(1, 1);
  private barn = paintBarn();

  private hour = 0;
  private turn = 0;
  private rise = ORDER.map(() => 0);
  private push = ORDER.map(() => 0);
  /** kotak teks di layar: bintang tidak digambar di belakangnya, supaya tidak terbaca sebagai tanda baca */
  calm: Box | null = null;

  constructor(
    private ctx: CanvasRenderingContext2D,
    private kit: Kit,
  ) {
    this.patterns = bayerPatterns(ctx);
    this.gate = new Lantern(paintGate(kit), GATE_H);
    const office = paintPostOffice();
    this.post = mkc(office.width, DOOR_H);
    const c = ctx2d(this.post);
    c.drawImage(office, 0, 0);
    c.drawImage(paintPillarBox(), office.width / 2 + PILLAR - 10, DOOR_H - 37);
  }

  layout(place: Place) {
    this.place = place;
    const { w, h, gy, spots, upright } = place;
    this.ctx.imageSmoothingEnabled = false;
    this.painted = -1;
    const scale = gy / SKY;

    this.skyIndex = new Uint8Array(w * gy);
    for (let y = 0; y < gy; y++)
      for (let x = 0; x < w; x++) {
        const up = gy - y;
        const d = (up * (1 + dither(x, y) * 0.16) + dither(x, y) * 9) / scale;
        let i = 0;
        while (i < STOPS.length - 1 && d >= STOPS[i + 1]) i++;
        this.skyIndex[y * w + x] = i;
      }
    this.sky = mkc(w, gy);

    const H = HILLS + h - gy;
    this.landIndex = new Uint8Array(w * H).fill(CLEAR);
    for (let x = 0; x < w; x++) {
      const far = Math.round(16 + vn(27, x / 74, 5.5) * 40);
      const close = Math.round(4 + vn(21, x / 52, 2.5) * 22);
      for (let y = 0; y < H; y++) {
        const up = HILLS - y;
        let i = CLEAR;
        if (up > 0) {
          if (up <= close) i = close - up < 1 ? NEAR + 1 : NEAR;
          else if (up <= far) i = far - up < 1 ? FAR + 1 : FAR;
        } else {
          const down = -up;
          const t = down / (h - gy) + dither(x, y) * 0.3;
          i = down === 0 ? LINE : down < 4 ? LINE + 1 : h2(8, x, y) > 0.994 ? LINE + 4 : t > 0.6 ? LINE + 3 : LINE + 2;
        }
        this.landIndex[y * w + x] = i;
      }
    }
    this.land = mkc(w, H);

    this.stars = [];
    const r = rng(19);
    for (let i = 0; i < (w * gy) / 950; i++) {
      const roll = r();
      this.stars.push({
        x: Math.floor(r() * w),
        y: Math.floor(Math.pow(r(), 1.3) * (gy - 46)),
        rank: r(),
        hue: roll > 0.86 ? MAZE.butter : roll > 0.74 ? MAZE.sky : roll > 0.4 ? MAZE.sand : MAZE.steel,
        beat: r() * 40,
      });
    }
    this.sun = makeSun(upright ? 34 : 50);
    this.moon = makeMoon(upright ? 24 : 34);
    // gugusnya di langit kosong sebelah kanan; kalau rumahnya ada di situ, di atas atapnya
    const over = Math.abs(spots[1] - w * 0.72) < NAP_W;
    this.cluster = upright
      ? placeCluster(w * 0.5, gy - 156, 64, 40)
      : placeCluster(w * 0.72, over ? (gy - NAP_H) / 2 : gy * 0.4, clamp(w * 0.24, 70, 130), clamp(over ? gy - NAP_H - 12 : gy * 0.34, 44, 84));
    this.clouds = (
      upright
        ? [[12, 46, 0.04, 148, 0.9], [27, 34, 0.62, 172, 1.3]]
        : [[12, 72, 0.16, gy * 0.72, 1.1], [27, 50, 0.36, gy * 0.5, 1.5], [33, 42, 0.64, gy * 0.82, 1.3]]
    ).map(([seed, size, x, up, v]) => ({ img: makeCloud(seed, size), x: x * w, y: Math.round(gy - up), v }));
  }

  /** Langsung ke jam robot ini, tanpa gerak. */
  snap(hot: Project) {
    const at = ORDER.indexOf(hot);
    this.hour = at;
    this.turn = 0;
    this.rise = ORDER.map((_, i) => (i === at ? 1 : 0));
    this.push = ORDER.map(() => 0);
  }

  /** Jam berputar ke robot terpilih; bangunannya melenting keluar dari tanah, yang lain masuk kembali. */
  step(dt: number, hot: Project | null) {
    const t = Math.min(dt, 34) / 1000;
    const at = hot ? ORDER.indexOf(hot) : 0;
    this.turn += ((at - this.hour) * 46 - this.turn * 2 * Math.sqrt(46)) * t;
    this.hour = clamp(this.hour + this.turn * t, 0, LAST);
    for (let i = 0; i <= LAST; i++) {
      // bangunan menunggu jamnya hampir sampai, jadi senja tidak pernah menyinari lumbung
      const up = hot !== null && i === at && Math.abs(this.hour - i) < 0.75;
      if (up) {
        this.push[i] += ((1 - this.rise[i]) * 210 - this.push[i] * 17) * t;
        this.rise[i] += this.push[i] * t;
      } else {
        this.push[i] = 0;
        this.rise[i] = Math.max(0, this.rise[i] - t / 0.2);
      }
    }
  }

  /** Warna saat ini: campuran dua jam terdekat. */
  private repaint() {
    const { w, gy } = this.place;
    const i = Math.min(LAST - 1, Math.floor(this.hour));
    const k = this.hour - i;
    const [a, b] = [HOURS[ORDER[i]], HOURS[ORDER[i + 1]]];
    const palette = new Uint32Array(256);
    a.forEach((c, n) => (palette[n] = pack(...(mix(c, b[n], k).map(Math.round) as unknown as Rgb))));
    const fill = (cv: HTMLCanvasElement, index: Uint8Array) => {
      const c = ctx2d(cv);
      const img = c.createImageData(cv.width, cv.height);
      const out = new Uint32Array(img.data.buffer);
      for (let n = 0; n < index.length; n++) out[n] = palette[index[n]];
      c.putImageData(img, 0, 0);
    };
    if (w && gy) fill(this.sky, this.skyIndex);
    fill(this.land, this.landIndex);
    this.painted = this.hour;
  }

  /** `reveal` 0..1: kemunculan pertama, piksel demi piksel. */
  draw(clock: number, pointer: Point | null, reveal = 1) {
    const { ctx: c, hour } = this;
    const { w, h, gy, spots, upright } = this.place;
    if (Math.abs(hour - this.painted) > 0.002) this.repaint();
    c.drawImage(this.sky, 0, 0);

    const night = clamp(1 - (hour - 1) / 1.3, 0, 1);
    const calm = this.calm;
    for (const s of this.stars) {
      if (s.rank >= night || Math.floor(clock / 180 + s.beat) % 40 < 2) continue;
      if (calm && s.x > calm[0] && s.x < calm[2] && s.y > calm[1] && s.y < calm[3]) continue;
      c.fillStyle = s.hue;
      c.fillRect(s.x, s.y, 1, 1);
    }
    // layar tegak yang pendek: benda langit berhenti di bawah teks, dan gugusnya mengalah
    const under = calm && upright ? calm[3] + 2 : -Infinity;
    const sisters = Math.min(...this.cluster.map((p) => p.y)) > under ? near(hour, 1) : 0;
    if (sisters > 0) {
      c.globalAlpha = Math.ceil(sisters * 5) / 5;
      paintCluster(c, this.cluster, Math.floor(clock / 150));
      c.globalAlpha = 1;
    }

    // bulan naik menuju tengah malam, matahari turun dari siang ke balik kantor pos lalu terbenam
    const R = this.moon.width >> 1;
    const m = ease(clamp(1 - hour, 0, 1));
    if (m > 0) c.drawImage(this.moon, Math.round(w * (upright ? 0.8 : 0.9 - m * 0.42)) - R, Math.round(Math.max(gy + R - m * (R + (upright ? 128 : gy * 0.6)), under + R)) - R);
    const S = this.sun.width >> 1;
    const noon = ease(clamp(hour - 2, 0, 1));
    const dusk = ease(clamp(hour - 1, 0, 1));
    if (dusk > 0) {
      const low = upright ? 96 : 92;
      const x = spots[2] + (w * (upright ? 0.79 : 0.48) - spots[2]) * noon;
      const up = low * dusk - S * (1 - dusk) + ((upright ? 124 : gy * 0.62) - low) * noon;
      c.drawImage(this.sun, Math.round(x) - S, Math.round(Math.max(gy - up, under + S)) - S);
    }
    const day = ease(clamp((hour - 2.2) / 0.8, 0, 1));
    if (day > 0)
      for (const cl of this.clouds) {
        const span = w + cl.img.width * 2;
        const at = ((cl.x + (clock / 1000) * cl.v) % span) - cl.img.width;
        // awan datang dari tepi kanan bersama paginya
        c.drawImage(cl.img, Math.round(at + (1 - day) * (w - at + 8)), Math.round(Math.max(cl.y, under)));
      }

    c.drawImage(this.land, 0, gy - HILLS);
    ORDER.forEach((p, i) => this.rise[i] > 0 && this.building(p, i, Math.round(spots[i]), clock, pointer));

    if (reveal < 1) {
      c.save();
      c.globalCompositeOperation = "destination-in";
      c.fillStyle = this.patterns[Math.floor(Math.max(0, reveal) * 16)];
      c.fillRect(0, 0, w, h);
      c.restore();
    }
  }

  private building(p: Project, i: number, X: number, clock: number, pointer: Point | null) {
    const { ctx: c } = this;
    const { gy } = this.place;
    const r = this.rise[i];
    // pegasnya sedikit kelewatan: kelebihannya dibalik jadi ayunan kecil ke bawah
    const shown = r > 1 ? 2 - r : r;
    const up = (full: number) => Math.round(full * shown);
    const put = (img: HTMLCanvasElement) => c.drawImage(img, 0, 0, img.width, up(img.height), X - img.width / 2, gy - up(img.height), img.width, up(img.height));
    const settled = r > 0.985;
    if (p === "maze") {
      const n = up(GATE_H);
      if (n > 0) this.gate.draw(c, 0, 0, GATE_W, n, X - GATE_W / 2, gy - n, gateGlows(GATE_W / 2, GATE_H, clock));
      if (settled) drawGateFire(c, this.kit, X, gy, clock);
    } else if (p === "alcyone") {
      put(this.nap);
      const beat = Math.floor(clock / 150);
      const n = gy - up(NAP_H) + NAP_STAR[1];
      if (n < gy) {
        c.fillStyle = "#8fdcff";
        const x = X - NAP_W / 2 + NAP_STAR[0];
        const arm = [3, 4, 5, 5, 4, 3, 3, 3][beat % 8];
        c.globalAlpha = 0.35;
        c.fillRect(x - arm, n - 1, arm * 2 + 1, 3);
        c.fillRect(x - 1, n - arm, 3, arm * 2 + 1);
        c.globalAlpha = 1;
        c.fillRect(x - arm, n, arm * 2 + 1, 1);
        c.fillRect(x, n - arm, 1, arm * 2 + 1);
        c.fillRect(x - 2, n - 2, 5, 5);
        c.fillStyle = "#ffffff";
        c.fillRect(x - 1, n - 1, 2, 2);
      }
    } else if (p === "mail") {
      put(this.post);
      if (settled) {
        const over = pointer ? [-1, 1].findIndex((s) => Math.abs(pointer.x - X - s * 50) < 14 && pointer.y > gy - 70 && pointer.y < gy) : -1;
        drawPostWindows(c, X, gy, [over === 0, true, over === 0, over === 1]);
        drawClockHands(c, X, gy);
        drawToss(c, X, gy, clock, TOSS);
      }
    } else put(this.barn);

    // debu saat dindingnya masih bergerak naik
    if (this.push[i] > 0.6) {
      const flake = Math.floor(clock / 50);
      c.fillStyle = `rgb(${HOURS[p][LINE].join(" ")})`;
      for (let n = 0; n < 10; n++) {
        const side = n % 2 ? 1 : -1;
        const size = h2(3, n, flake) > 0.6 ? 2 : 1;
        c.fillRect(X + side * (66 + Math.floor(h2(1, n, flake) * 22)), gy - 1 - Math.floor(h2(2, n, flake) * 9), size, size);
      }
    }
  }
}
