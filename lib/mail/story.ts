/**
 * Cerita di bawah ruang sortir: satu surat menempuh ban yang sama, dari antrian sampai kotak masuk atau
 * mesin penghancur. Semuanya fungsi murni dari `p` (0..1, kemajuan gulir), jadi menggulir ke atas
 * memutar balik adegannya, termasuk kertas yang sudah terpotong.
 *
 * Ukuran dalam piksel dunia seperti room.ts. Layar sempit melihat sebagian dunia; kameranya ikut surat.
 */
import { ctx2d, mkc } from "@/lib/farm/art";
import { getMailArt, paintRoom, type MailArt } from "@/lib/mail/art";
import { DIAL_H, DIAL_W, drawDial } from "@/lib/mail/dial";
import { K, PAPERS, box } from "@/lib/mail/palette";
import { drawBelt, drawHands, paintTube } from "@/lib/mail/parts";
import { T, beatAt, clamp, seg, type Beat } from "@/lib/mail/story-beats";

const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export type StoryStage = {
  /** lebar yang terlihat */
  view: number;
  h: number;
  /** titik tengah keempat tempat: antrian, pemindai, timbangan, percabangan. null = susunan layar sempit */
  spots: [number, number, number, number] | null;
};
export type StoryLetter = { spam: boolean; words: number };

const NARROW: [number, number, number, number] = [62, 178, 308, 424];
/** ruang di kanan percabangan untuk kotak masuk dan benderanya */
const RIGHT = 78;
/** mesin penghancur + keranjang di bawah permukaan ban */
const BELOW = 66;
const STRIPS = 13;

export class StoryBelt {
  private art: MailArt = getMailArt();
  private stage!: StoryStage;
  private w = 1;
  private by = 0;
  private at = NARROW;
  private back = mkc(1, 1);
  private tube = { glass: mkc(1, 1), front: mkc(1, 1) };
  private dial = mkc(DIAL_W, DIAL_H);
  private d2d = ctx2d(this.dial);
  private clock: [number, number] | null = null;

  constructor(private faces: CanvasImageSource) {}

  layout(stage: StoryStage) {
    this.stage = stage;
    const { view, h } = stage;
    this.w = stage.spots ? view : Math.max(view, NARROW[3] + RIGHT);
    const [line, read, weigh, sort] = stage.spots ?? NARROW;
    this.at = [line, read, weigh, Math.min(sort, this.w - RIGHT)];
    // layar tinggi: sebagian sisanya jadi lantai, bukan dinding kosong semua
    this.by = h - BELOW - Math.max(0, Math.round(Math.min(48, (h - 176) * 0.4)));
    this.paintBack();
  }

  private get shred() {
    return { x: this.at[3] - 21, y: this.by + 4 };
  }
  private get inbox() {
    return { x: this.at[3] + 14, y: Math.max(4, this.by - 104) };
  }
  private get tubeX() {
    return this.at[3] - 8;
  }

  private paintBack() {
    const { w, by, art: A } = this;
    const { h } = this.stage;
    const [line, , weigh, sort] = this.at;
    const back = mkc(w, h);
    const c = ctx2d(back);
    const gap = this.tubeX - (weigh + 46);
    c.drawImage(paintRoom(w, h, by - 40, by - 8, line - 20), 0, 0);
    const shadow = (x: number, y: number, ww: number, hh: number) => {
      c.fillStyle = "rgba(90,58,31,0.16)";
      c.fillRect(x, y, ww, hh);
    };

    const cab = Math.max(3, Math.round(line - 52));
    shadow(cab + 4, by - 70, 82, 60);
    c.drawImage(A.cabinet, cab, by - 80);
    this.clock = null;
    // jendela dan jam di antara timbangan dan tabung, kalau dindingnya cukup lebar
    if (gap > 58) {
      const x = Math.round(weigh + 46 + (gap - 44) / 2);
      shadow(x + 4, by - 88, 44, 38);
      c.drawImage(A.window, x, by - 92);
    }
    if (this.at[1] - 40 - (cab + 82) > 34) {
      const x = cab + 90;
      shadow(x + 2, by - 72, 19, 19);
      c.drawImage(A.clock, x, by - 75);
      this.clock = [x + 9, by - 66];
    }
    shadow(this.inbox.x + 4, this.inbox.y + 4, 55, 48);

    c.fillStyle = "rgba(35,32,46,0.2)";
    c.fillRect(0, by + 42, sort - 8, 5);
    c.drawImage(A.sacks, Math.max(4, cab + 6), by + BELOW - 34);
    if (w - (this.shred.x + 46) > 44) c.drawImage(A.parcels, this.shred.x + 50, by + BELOW - 38);

    // tiang timbangan berdiri di belakang ban
    box(c, K.ink, weigh - 5, by - 36, 10, 38);
    box(c, K.iron, weigh - 4, by - 36, 8, 38);
    box(c, K.steel, weigh - 4, by - 36, 2, 38);

    this.back = back;
    this.tube = paintTube(w, h, { x: this.tubeX, top: this.inbox.y + 14, bottom: by - 3, to: this.inbox.x });
  }

  /** Titik tengah surat di ban. */
  private letterX(p: number) {
    const [line, read, weigh, sort] = this.at;
    return (
      line +
      (read - line) * inOut(seg(p, ...T.toRead)) +
      (weigh - read) * inOut(seg(p, ...T.toWeigh)) +
      (sort - 4 - weigh) * inOut(seg(p, ...T.toSort))
    );
  }

  /** `clock` hanya untuk napas robot dan lampu; `still` mematikannya. */
  draw(ctx: CanvasRenderingContext2D, p: number, clock: number, letter: StoryLetter, threshold: number, still: boolean) {
    const { w, by, art: A } = this;
    const { view, h } = this.stage;
    const [, read, weigh, sort] = this.at;
    const end = sort - 9;
    const lx = this.letterX(p);
    const beat = beatAt(p, letter.words);
    const t = still ? 0 : clock;
    const cam = Math.round(clamp(lx - view * 0.44, 0, w - view));

    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view, h);
    ctx.setTransform(1, 0, 0, 1, -cam, 0);
    ctx.drawImage(this.back, 0, 0);
    if (this.clock) drawHands(ctx, ...this.clock);

    // robotnya: membaca, menimbang, lalu senang setelah suratnya dicap
    const busy = p >= T.read[0] && !beat.stamped;
    const face = beat.stamped ? 3 : !busy ? 0 : Math.floor(t / 210) % 3 ? 2 : 1;
    const breathe = !still && Math.floor(t / 620) % 2 ? 1 : 0;
    ctx.drawImage(this.faces, face * 32, 0, 32, 32, read - 62, by - 32 - breathe, 32, 32);

    ctx.drawImage(this.tube.glass, 0, 0);
    drawBelt(ctx, by, end, (((Math.round(lx) % 8) + 8) % 8));
    this.drawGate(ctx, end, p, letter.spam);

    // yang antri di belakangnya maju satu tempat setiap suratnya pindah
    const shift = (inOut(seg(p, ...T.toRead)) + inOut(seg(p, ...T.toWeigh)) * 0.5) * 31;
    for (const [i, img] of [A.postcard, A.letters[3], A.parcel].entries()) {
      const x = Math.round(Math.min(this.at[0] - 31 * (i + 1) + shift, read - 74 - 31 * i) - 13);
      box(ctx, "rgba(0,0,0,0.3)", x + 2, by, 24, 1);
      ctx.drawImage(img, x, by - 17);
    }

    this.drawScanner(ctx, read, beat, letter, p, t);
    this.drawScale(ctx, weigh, p, lx, letter.spam, threshold);
    const mail = letter.spam ? A.letters[1] : A.letters[0];
    this.drawLetter(ctx, p, lx, mail, beat, letter.spam);
    ctx.drawImage(this.tube.front, 0, 0);
    this.drawInbox(ctx, p, letter.spam);
    this.drawShredder(ctx, p, mail, letter.spam);
    // kaki depan pemindai menutup tepi amplop
    const sx = read - 23;
    ctx.drawImage(A.scanner, 0, 40, 8, 17, sx, by - 6, 8, 17);
    ctx.drawImage(A.scanner, 39, 40, 8, 17, sx + 39, by - 6, 8, 17);
  }

  /** Lidah pengarah di ujung ban: naik untuk surat aman, turun untuk spam. */
  private drawGate(c: CanvasRenderingContext2D, end: number, p: number, spam: boolean) {
    const k = inOut(seg(p, T.toSort[0], T.toSort[0] + 0.05)) * (1 - inOut(seg(p, 0.95, 1)));
    const a = (spam ? 1 : -1) * k * 0.95;
    for (let i = 0; i < 13; i++) {
      const x = Math.round(end - 1 + Math.cos(a) * i);
      const y = Math.round(this.by + 1 + Math.sin(a) * i);
      box(c, K.ink, x, y - 1, 2, 4);
      box(c, Math.floor(i / 3) % 2 ? K.ink : K.gold, x, y, 2, 2);
    }
  }

  private drawScanner(c: CanvasRenderingContext2D, at: number, { read, stamped }: Beat, letter: StoryLetter, p: number, t: number) {
    const x = at - 23;
    const top = this.by - 46;
    box(c, K.ink, x + 19, 0, 9, top + 1);
    for (let y = 0; y < top; y++) box(c, y % 3 === 0 ? K.steelLo : K.steel, x + 20, y, 7, 1);
    c.drawImage(this.art.scanner, x, top);
    const reading = read > 0 && p < T.read[1];
    const verdict = letter.spam ? K.lampRed : K.lampGreen;
    box(c, stamped ? verdict : reading ? (Math.floor(t / 170) % 2 ? K.goldLo : K.gold) : K.coal, x + 18, top + 5, 11, 5);
    box(c, "rgba(255,255,255,0.45)", x + 18, top + 5, 4, 1);
    // satu balok per kata yang sudah dibaca
    for (let i = 0; i < Math.min(14, read); i++) {
      const X = x + 10 + (i % 7) * 4;
      const Y = top + 17 + Math.floor(i / 7) * 4;
      box(c, K.led, X - 1, Y - 1, 5, 5);
      box(c, stamped ? verdict : K.steelHi, X, Y, 3, 3);
    }
  }

  /** Timbangan: pelat di ban yang turun sedikit di bawah surat, dan meteran besar di atasnya. */
  private drawScale(c: CanvasRenderingContext2D, at: number, p: number, lx: number, spam: boolean, threshold: number) {
    const { by } = this;
    const sunk = Math.abs(lx - at) < 4 && p >= T.toWeigh[1] - 0.01 ? 1 : 0;
    box(c, K.ink, at - 19, by - 2 + sunk, 38, 5);
    box(c, K.steelHi, at - 18, by - 1 + sunk, 36, 1);
    box(c, K.steel, at - 18, by + sunk, 36, 2);

    const goal = spam ? threshold + (1 - threshold) * 0.6 : threshold * 0.14;
    const k = seg(p, ...T.weigh);
    // ayunan teredam, berhenti tepat sebelum capnya jatuh
    drawDial(this.d2d, goal * (1 - Math.exp(-5 * k) * Math.cos(k * 15)) * (k > 0 ? 1 : 0), threshold);
    const x = at - DIAL_W / 2;
    const y = by - 86;
    box(c, "rgba(90,58,31,0.16)", x - 1, y + 2, DIAL_W + 10, DIAL_H + 10);
    box(c, K.ink, x - 5, y - 4, DIAL_W + 10, DIAL_H + 9);
    box(c, K.iron, x - 4, y - 3, DIAL_W + 8, DIAL_H + 7);
    box(c, K.steel, x - 4, y - 3, DIAL_W + 8, 1);
    box(c, "#efe3c8", x - 2, y - 1, DIAL_W + 4, DIAL_H + 3);
    c.drawImage(this.dial, x, y);
  }

  private drawLetter(c: CanvasRenderingContext2D, p: number, lx: number, img: HTMLCanvasElement, beat: Beat, spam: boolean) {
    const { by } = this;
    if (!spam && p >= T.sort[0]) {
      this.drawCapsule(c, seg(p, ...T.sort));
      return;
    }
    const fall = spam ? seg(p, ...T.drop) : 0;
    const x = Math.round(lx) - 13;
    // di timbangan suratnya ikut naik setebal pelatnya
    const on = Math.abs(lx - this.at[2]) < 30 ? 1 : 0;
    const y = by - 17 - on + Math.round(fall * fall * 24);
    const vis = spam ? Math.min(18, this.shred.y + 5 - y) : 18;
    if (vis <= 0) return;
    if (!fall) box(c, "rgba(0,0,0,0.3)", x + 2, by - on, 24, 1);
    c.drawImage(img, 0, 0, 26, vis, x, y, 26, vis);
    if (beat.stamped && vis >= 12) {
      const color = spam ? K.red : K.green;
      box(c, color, x + 5, y + 6, 14, 6);
      box(c, K.paper, x + 6, y + 7, 12, 4);
      box(c, color, x + 8, y + 8, 8, 2);
    }
    if (p > T.read[0] && p < T.read[1]) {
      // sorot pemindai menyapu sekali per kata
      const k = (seg(p, ...T.read) * 7) % 1;
      const q = Math.round(by - 29 + Math.abs(k * 2 - 1) * 28);
      const X = this.at[1] - 15;
      box(c, "rgba(93,240,140,0.75)", X, q, 31, 1);
      box(c, "rgba(93,240,140,0.18)", X, q - 3, 31, 3);
    }
  }

  private drawCapsule(c: CanvasRenderingContext2D, k: number) {
    const { inbox, tubeX, by } = this;
    const top = inbox.y + 14;
    const rise = clamp(k / 0.74, 0, 1);
    const turn = clamp((k - 0.74) / 0.26, 0, 1);
    const x = Math.round(tubeX + 3 + (inbox.x + 2 - tubeX - 3) * turn);
    const y = Math.round(by - 20 + (top - by + 20) * inOut(rise));
    c.save();
    c.beginPath();
    c.rect(tubeX + 1, top, inbox.x - tubeX, by - top);
    c.clip();
    if (rise > 0.06 && rise < 1)
      for (let i = 0; i < 4; i++) box(c, `rgba(255,255,255,${0.6 - i * 0.12})`, x + 2 + ((i * 5) % 9), y + 18 + i * 5, 1, 4);
    c.drawImage(this.art.capsules[0], x, y);
    c.restore();
  }

  private drawInbox(c: CanvasRenderingContext2D, p: number, spam: boolean) {
    const { x, y } = this.inbox;
    const up = spam ? 0 : inOut(seg(p, 0.93, 0.97));
    const mast = Math.round(up * 14);
    box(c, K.ink, x + 54, y + 16 - mast, 2, 10 + mast);
    if (up > 0.5) {
      box(c, K.ink, x + 44, y - Math.round(up * 8), 11, 8);
      box(c, K.red, x + 45, y + 1 - Math.round(up * 8), 9, 6);
    } else {
      box(c, K.ink, x + 54, y + 15 - mast, 4, 5);
      box(c, K.red, x + 55, y + 16 - mast, 2, 3);
    }
    c.drawImage(this.art.inbox, x, y);
    const pile = !spam && p >= T.sort[1] - 0.02 ? 4 : 3;
    for (let q = 0; q < pile; q++) {
      const jog = (q * 3) % 4;
      box(c, K.ink, x + 9 + jog, y + 30 - q * 2, 35, 2);
      box(c, PAPERS[q === 3 ? 0 : q + 1], x + 10 + jog, y + 30 - q * 2, 33, 1);
    }
    box(c, "rgba(255,255,255,0.16)", x + 7, y + 12, 6, 20);
    box(c, "rgba(255,255,255,0.16)", x + 15, y + 12, 2, 20);
  }

  /** Suratnya keluar di bawah sebagai irisan selebar 2 piksel, tiap irisan jatuh sendiri ke keranjang. */
  private drawShredder(c: CanvasRenderingContext2D, p: number, img: HTMLCanvasElement, spam: boolean) {
    const { x, y } = this.shred;
    const A = this.art;
    const k = spam ? seg(p, T.drop[0] + 0.02, T.sort[1]) : 0;
    const on = k > 0 && k < 1;
    const shake = on && Math.floor(k * 60) % 2 ? 1 : 0;
    const bin = y + 32;
    c.drawImage(A.bin, x - 1, bin);
    if (k > 0) {
      c.save();
      c.beginPath();
      c.rect(x, bin, 40, 27);
      c.clip();
      for (let i = 0; i < STRIPS; i++) {
        const order = (i * 5) % STRIPS;
        const q = clamp((k - order * 0.035) / 0.55, 0, 1);
        if (q === 0) continue;
        const X = Math.round(x + 7 + i * 2 + (i - 6) * 0.9 * q);
        const Y = Math.round(bin - 18 + q * q * (26 - (order % 4) * 2));
        c.drawImage(img, i * 2, 0, 2, 18, X, Y, 2, 18);
      }
      c.restore();
    }
    c.drawImage(A.shredder, x + shake, y);
    box(c, on ? K.gold : "#5b2020", x + 32 + shake, y + 23, 3, 3);
  }
}
