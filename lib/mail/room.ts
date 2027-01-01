/**
 * Ruang sortir Mail AI: satu ruangan selebar layar. Ban berjalan membawa surat dari kiri ke
 * pemindai, lalu surat aman naik lewat tabung kaca ke kotak masuk dan spam jatuh ke mesin
 * penghancur. Monitor besar di atas pemindai adalah elemen DOM (components/mail/mail-monitor.tsx).
 *
 * Tata letaknya dihitung dari lebar layar. Layar lebar: kotak masuk dan lemari di kiri-kanan
 * monitor. Layar sempit: monitor selebar layar, jadi kotak masuk turun ke samping pemindai.
 * Semua ukuran piksel dunia; dindingnya transparan, wallpaper-nya dari CSS.
 */
import { ctx2d, mkc } from "@/lib/farm/art";
import { h2 } from "@/lib/farm/noise";
import { getMailArt, paintRoom, textWidth, tiny, type MailArt } from "@/lib/mail/art";
import { K, PAPERS, box } from "@/lib/mail/palette";
import { drawBelt, drawHands, paintTube } from "@/lib/mail/parts";
import { ARRIVE_MS, LEAVE_MS, type MailView } from "@/lib/mail/store";
import type { PostItem } from "@/lib/post/api";

/** Lembar wajah robot di ruangan (4 × 32×32): diam, bicara, berpikir, senang. */
const FACES = { idle: 0, talk: 1, think: 2, happy: 3 } as const;

/** Tinggi pemindai + kabelnya: jarak terdekat permukaan ban ke bawah monitor. */
const MACHINE = 54;
/**
 * Lantai di bawah permukaan ban, sampai tepi meja. Kalau ruangannya lebih tinggi, mesinnya turun
 * dan kabel serta tabungnya memanjang. MACHINE + 27 = jarak bawah monitor di app/(robots)/mail/page.tsx.
 */
const FLOOR_MAX = 58;

export type RoomStage = { w: number; h: number; monitor: { x0: number; y0: number; x1: number; y1: number } };
type RoomState = Pick<MailView, "item" | "phase" | "read" | "queue" | "mine" | "inbox" | "shredded"> & {
  /** ms sejak fase mulai */
  t: number;
  /** reduced motion: adegan diam, hanya isinya yang berganti */
  still: boolean;
};

type Plan = {
  wide: boolean;
  /** permukaan ban */
  by: number;
  /** garis lantai */
  gy: number;
  scan: number;
  robot: number;
  /** ujung ban */
  end: number;
  tube: { x: number; top: number };
  inbox: { x: number; y: number };
  shred: { x: number; y: number };
  cabinet: { x: number; y: number } | null;
};

const ENV_W = 24;
const SLOT = 31;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const looks = (id: string) => {
  let h = 7;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
};

export class Mailroom {
  private art: MailArt = getMailArt();
  private stage!: RoomStage;
  private plan!: Plan;
  private back = mkc(1, 1);
  private front = mkc(1, 1);
  private glass = mkc(1, 1);
  /** posisi x tiap amplop yang antri; mengejar tempatnya setiap frame */
  private line = new Map<string, number>();
  /** kartu yang masih terbang dari meja: tempatnya sudah ada, kartunya belum digambar */
  private held = new Map<string, number>();
  private from = { seq: -1, x: -30 };
  private flagAt = -1e9;
  /** jumlah di kotak masuk pada frame sebelumnya; bertambah = benderanya naik */
  private landed = 0;

  constructor(private faces: CanvasImageSource) {}

  /* ── tata letak ── */

  layout(stage: RoomStage) {
    this.stage = stage;
    const { w, h, monitor: m } = stage;
    const by = Math.max(m.y1 + MACHINE, h - FLOOR_MAX);
    const wide = Math.min(m.x0, w - m.x1) >= 80;
    const inboxX = wide ? Math.min(w - 60, m.x1 + 25) : w - 58;
    const inbox = { x: inboxX, y: wide ? m.y0 + 5 : by - 51 };
    const tubeX = inbox.x - 22;
    const end = tubeX - 1;
    const scan = wide ? Math.round((m.x0 + m.x1) / 2) - 23 : Math.round(Math.min(w * 0.43, end - 31)) - 23;
    this.plan = {
      wide,
      by,
      gy: by - 8,
      scan,
      robot: scan - (wide ? 44 : 37),
      end,
      tube: { x: tubeX, top: inbox.y + (wide ? 14 : 12) },
      inbox,
      shred: { x: end - 12, y: by + 4 },
      cabinet: m.x0 >= 84 ? { x: Math.max(2, Math.round(m.x0 / 2) - 42), y: by - 80 } : null,
    };
    this.line.clear();
    this.paintBack();
  }

  /** Titik di ban tempat kartu ke-`i` menunggu (piksel dunia), untuk animasi kartu terbang. */
  slot(i: number) {
    return { x: this.plan.robot - 34 - i * SLOT, y: this.plan.by - 16 };
  }

  /** Jangan gambar kartu ini dulu; animasi terbangnya yang mengantarnya ke tempatnya. */
  hold(id: string, ms: number) {
    this.held.set(id, performance.now() + ms);
  }
  postcard() {
    return this.art.postcard.toDataURL();
  }

  private paintBack() {
    const { w, h, monitor: m } = this.stage;
    const p = this.plan;
    const A = this.art;
    const back = mkc(w, h);
    const c = ctx2d(back);
    const top = p.by - 40;
    c.drawImage(paintRoom(w, h, top, p.gy, p.cabinet ? p.cabinet.x + 34 : null), 0, 0);

    // rel gantungan di batas atas ruangan, dan dua pengait monitor
    box(c, K.kraft, 0, 0, w, 1);
    box(c, K.oakHi, 0, 1, w, 2);
    box(c, K.ink, 0, 3, w, 1);
    for (const x of [m.x0 + 18, m.x1 - 22]) {
      box(c, K.ink, x - 1, 1, 6, m.y0 - 1);
      box(c, K.steel, x, 1, 4, m.y0 - 1);
      box(c, K.steelHi, x, 1, 1, m.y0 - 1);
    }

    const shadow = (x: number, y: number, ww: number, hh: number) => {
      c.fillStyle = "rgba(90,58,31,0.16)";
      c.fillRect(x, y, ww, hh);
    };
    if (p.cabinet) {
      const { x, y } = p.cabinet;
      shadow(x + 4, y + 10, 82, 60);
      c.drawImage(A.cabinet, x, y);
      const wy = Math.max(6, Math.round((y + 2 - 40) / 2) + 1);
      if (y > 46) {
        shadow(x + 10, wy + 3, 44, 38);
        c.drawImage(A.window, x + 6, wy);
        c.drawImage(A.clock, x + 58, wy + 8);
        this.clockAt = [x + 67, wy + 17];
      } else this.clockAt = null;
    } else this.clockAt = null;

    shadow(p.inbox.x + 4, p.inbox.y + 4, 55, 48);
    if (p.wide) {
      const px = Math.min(w - 32, p.inbox.x + 26);
      const py = p.inbox.y + 58;
      if (py + 34 < top) {
        shadow(px + 3, py + 3, 26, 32);
        c.drawImage(A.poster, px, py);
      }
    }

    // lantai: karung di kiri, paket dan tanaman di kanan
    const floor = h;
    c.fillStyle = "rgba(35,32,46,0.2)";
    c.fillRect(0, p.by + 42, p.end, 5);
    // karung hanya kalau kolong bannya cukup tinggi
    if (p.robot > 60 && h - p.by >= 44) c.drawImage(A.sacks, Math.max(4, p.cabinet ? p.cabinet.x + 8 : 4), floor - 34);
    const right = p.shred.x + 44;
    if (w - right > 46) c.drawImage(A.parcels, Math.min(w - 46, right + 6), floor - 38);
    // di layar sempit kotak masuk menggantung rendah, jadi tanamannya tidak muat
    if (p.wide) c.drawImage(A.plant, w - 24, floor - 64);

    this.back = back;
    const tube = paintTube(w, h, { ...p.tube, bottom: p.by - 3, to: p.inbox.x });
    this.glass = tube.glass;
    this.front = tube.front;
  }
  private clockAt: [number, number] | null = null;

  /* ── satu frame ── */

  draw(ctx: CanvasRenderingContext2D, dt: number, clock: number, s: RoomState) {
    const { w, h } = this.stage;
    const p = this.plan;
    const A = this.art;
    const t = s.still ? 0 : clock;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.back, 0, 0);
    if (this.clockAt) drawHands(ctx, ...this.clockAt);

    // robot di belakang ban
    const { phase } = s;
    const spam = s.item?.result.verdict === "spam";
    let face: number = FACES.idle;
    if (phase === "read") face = Math.floor(t / 210) % 3 ? FACES.think : FACES.talk;
    else if (phase === "verdict") face = spam ? FACES.think : FACES.happy;
    else if (phase === "leave") face = FACES.happy;
    const breathe = !s.still && Math.floor(t / 620) % 2 ? 1 : 0;
    ctx.drawImage(this.faces, face * 32, 0, 32, 32, p.robot, p.by - 32 - breathe, 32, 32);

    ctx.drawImage(this.glass, 0, 0);

    const rolling = !s.still && (phase === "arrive" || (phase === "leave" && s.t < LEAVE_MS * 0.42));
    drawBelt(ctx, p.by, p.end, rolling ? Math.floor(t / 34) % 8 : 0);
    this.drawQueue(ctx, dt, s);
    this.drawScanner(ctx, t, s);

    // surat di dalam tabung digambar di depan kacanya, lalu kilap kaca menimpanya
    const shredding = this.drawLetter(ctx, s);
    ctx.drawImage(this.front, 0, 0);
    this.drawInbox(ctx, clock, s);
    this.drawShredder(ctx, t, s, shredding);

    // kaki depan pemindai menutup tepi amplop
    ctx.drawImage(A.scanner, 0, 40, 8, 17, p.scan, p.by - 6, 8, 17);
    ctx.drawImage(A.scanner, 39, 40, 8, 17, p.scan + 39, p.by - 6, 8, 17);
  }

  private sprite({ id, origin }: PostItem) {
    if (origin === "user") return this.art.postcard;
    const n = looks(id) % 5;
    return n === 4 ? this.art.parcel : this.art.letters[n];
  }

  /** Surat pengunjung yang menunggu; maju satu tempat begitu yang terdepan diambil. */
  private drawQueue(c: CanvasRenderingContext2D, dt: number, s: RoomState) {
    const { by } = this.plan;
    for (const id of this.line.keys()) if (!s.queue.includes(id)) this.line.delete(id);
    s.queue.forEach((id, i) => {
      const goal = this.slot(i).x;
      const until = this.held.get(id);
      if (until !== undefined) {
        this.line.set(id, goal);
        if (performance.now() < until) return;
        this.held.delete(id);
      }
      if (goal < -60) return;
      const x = this.line.get(id) ?? (s.still ? goal : Math.min(goal, -ENV_W - 4 - i * 6));
      const next = s.still ? goal : Math.abs(goal - x) < 0.6 ? goal : x + (goal - x) * (1 - Math.exp(-dt / 170));
      this.line.set(id, next);
      const X = Math.round(next);
      c.fillStyle = "rgba(0,0,0,0.3)";
      c.fillRect(X + 1, by, 24, 1);
      c.drawImage(this.art.postcard, X - 1, by - 17);
      if (s.mine.has(id)) this.drawFlag(c, X, by - 17);
    });
  }

  private drawFlag(c: CanvasRenderingContext2D, x: number, y: number) {
    box(c, K.ink, x + 2, y - 13, 1, 13);
    box(c, K.ink, x + 2, y - 14, 17, 9);
    box(c, K.gold, x + 3, y - 13, 15, 7);
    tiny(c, "YOU", x + 5, y - 12, K.ink);
  }

  /** Surat di ban. Mengembalikan umur penghancuran (ms), atau -1 bila tidak sedang dihancurkan. */
  private drawLetter(c: CanvasRenderingContext2D, s: RoomState) {
    const { item, phase } = s;
    if (!item || phase === "wait") return -1;
    const p = this.plan;
    const stop = p.scan + 12;
    const img = this.sprite(item);
    if (this.from.seq !== item.seq) this.from = { seq: item.seq, x: this.line.get(item.id) ?? -30 };
    let x = stop;
    let y = p.by - 17;
    if (phase === "arrive" && !s.still) x = this.from.x + (stop - this.from.x) * inOut(clamp(s.t / ARRIVE_MS, 0, 1));
    if (phase === "leave") {
      if (s.still) return -1;
      const k = clamp(s.t / LEAVE_MS, 0, 1);
      const exit = p.end - 12;
      if (k < 0.4) x = stop + (exit - stop) * inOut(k / 0.4);
      else if (item.result.verdict === "ham") {
        this.drawCapsule(c, item, (k - 0.4) / 0.6);
        return -1;
      } else {
        const fall = clamp((k - 0.4) / 0.16, 0, 1);
        x = exit + 3;
        y += fall * fall * 22;
        // bagian yang sudah masuk celah mesin tidak digambar
        const vis = Math.round(p.shred.y + 5 - y);
        if (vis > 0) c.drawImage(img, 0, 0, 26, Math.min(18, vis), Math.round(x) - 1, Math.round(y), 26, Math.min(18, vis));
        return fall < 0.3 ? -1 : (k - 0.4) * LEAVE_MS - 50;
      }
    }
    const X = Math.round(x);
    c.fillStyle = "rgba(0,0,0,0.3)";
    c.fillRect(X + 1, p.by, 24, 1);
    c.drawImage(img, X - 1, y);
    if (s.mine.has(item.id) && phase !== "verdict") this.drawFlag(c, X, y);
    if (phase === "verdict" || phase === "leave") {
      const color = item.result.verdict === "spam" ? K.red : K.green;
      box(c, color, X + 4, y + 6, 14, 6);
      box(c, K.paper, X + 5, y + 7, 12, 4);
      box(c, color, X + 7, y + 8, 8, 2);
    }
    if (phase === "read" && !s.still) {
      // sorot pemindai naik turun
      const q = p.by - 30 + (Math.floor(s.t / 30) % 29);
      c.fillStyle = "rgba(93,240,140,0.75)";
      c.fillRect(p.scan + 8, q, 31, 1);
      c.fillStyle = "rgba(93,240,140,0.18)";
      c.fillRect(p.scan + 8, q - 3, 31, 3);
    }
    return -1;
  }

  private drawCapsule(c: CanvasRenderingContext2D, item: PostItem, k: number) {
    const { tube, inbox, by } = this.plan;
    const n = looks(item.id) % 5;
    const img = this.art.capsules[item.origin === "user" ? 0 : n];
    const x0 = tube.x + 3;
    const y0 = by - 20;
    const y1 = tube.top;
    const rise = clamp(k / 0.78, 0, 1);
    const y = Math.round(y0 + (y1 - y0) * rise * rise * (3 - 2 * rise));
    const x = Math.round(x0 + (inbox.x + 2 - x0) * clamp((k - 0.78) / 0.22, 0, 1));
    // jejak angin di bawah surat
    if (rise > 0.08 && rise < 1)
      for (let i = 0; i < 4; i++) {
        c.fillStyle = `rgba(255,255,255,${0.5 - i * 0.1})`;
        c.fillRect(x + 2 + ((i * 5) % 9), y + 18 + i * 5, 1, 4);
      }
    c.save();
    c.beginPath();
    c.rect(tube.x + 1, tube.top, inbox.x - tube.x, by - tube.top);
    c.clip();
    c.drawImage(img, x, y);
    c.restore();
  }

  private drawScanner(c: CanvasRenderingContext2D, t: number, s: RoomState) {
    const { scan: x, by } = this.plan;
    const { monitor: m } = this.stage;
    const top = by - 46;
    // kabel ke monitor
    box(c, K.ink, x + 19, m.y1 - 1, 9, top - m.y1 + 2);
    for (let y = m.y1; y < top; y++) box(c, y % 3 === 0 ? K.steelLo : K.steel, x + 20, y, 7, 1);
    c.drawImage(this.art.scanner, x, top);
    const lamp =
      s.phase === "read"
        ? Math.floor(t / 170) % 2
          ? K.gold
          : K.goldLo
        : s.phase === "verdict"
          ? s.item?.result.verdict === "spam"
            ? K.lampRed
            : K.lampGreen
          : K.coal;
    box(c, lamp, x + 18, top + 5, 11, 5);
    c.fillStyle = "rgba(255,255,255,0.45)";
    c.fillRect(x + 18, top + 5, 4, 1);

    // satu balok kecil per kata yang sudah dibaca; warnanya baru ada setelah dicap
    if (s.item && (s.phase === "read" || s.phase === "verdict")) {
      const color = s.phase === "read" ? K.steel : s.item.result.verdict === "spam" ? K.lampRed : K.lampGreen;
      for (let i = 0; i < Math.min(14, s.read); i++) {
        const X = x + 10 + (i % 7) * 4;
        const Y = top + 17 + Math.floor(i / 7) * 4;
        box(c, K.led, X - 1, Y - 1, 5, 5);
        box(c, color, X, Y, 3, 3);
      }
    }
  }

  private drawInbox(c: CanvasRenderingContext2D, clock: number, s: RoomState) {
    const { x, y } = this.plan.inbox;
    if (s.inbox > this.landed) this.flagAt = clock;
    this.landed = s.inbox;
    const up = clock - this.flagAt < 1_700;
    // bendera di samping, naik setiap ada surat masuk
    box(c, K.ink, x + 54, up ? y - 7 : y + 16, 2, up ? 24 : 10);
    if (up) {
      box(c, K.ink, x + 44, y - 8, 11, 8);
      box(c, K.red, x + 45, y - 7, 9, 6);
    } else {
      box(c, K.ink, x + 54, y + 15, 4, 5);
      box(c, K.red, x + 55, y + 16, 2, 3);
    }
    c.drawImage(this.art.inbox, x, y);
    // tumpukan surat di balik kaca; penuh di sembilan, lalu dikosongkan
    const pile = s.inbox === 0 ? 0 : ((s.inbox - 1) % 9) + 1;
    for (let q = 0; q < pile; q++) {
      const Y = y + 30 - q * 2;
      const jog = Math.floor(h2(9, q, 4) * 4);
      box(c, K.ink, x + 9 + jog, Y, 35, 2);
      box(c, PAPERS[q % 4], x + 10 + jog, Y, 33, 1);
    }
    c.fillStyle = "rgba(255,255,255,0.16)";
    c.fillRect(x + 7, y + 12, 6, 20);
    c.fillRect(x + 15, y + 12, 2, 20);
    this.counter(c, s.inbox, x + 51, y + 4, K.lampGreen);
  }

  /** Penghitung LED, rata kanan di `right`. */
  private counter(c: CanvasRenderingContext2D, n: number, right: number, y: number, color: string) {
    const text = n < 1_000 ? String(n) : `${Math.floor(n / 1_000)}K`;
    const tw = textWidth(text);
    box(c, K.led, right - tw - 3, y - 1, tw + 4, 7);
    tiny(c, text, right - tw - 1, y, color);
  }

  private drawShredder(c: CanvasRenderingContext2D, t: number, s: RoomState, age: number) {
    const { x, y } = this.plan.shred;
    const busy = age >= 0;
    const shake = busy && Math.floor(t / 42) % 2 ? 1 : 0;
    const bin = { x: x - 1, y: y + 32 };
    c.drawImage(this.art.bin, bin.x, bin.y);
    const pile = Math.min(60, s.shredded * 6);
    for (let q = 0; q < pile; q++) {
      const X = bin.x + 2 + Math.floor(h2(17, q, 5) * 38);
      const Y = bin.y + 14 - Math.floor(q / 12) * 2 - Math.floor(h2(17, 5, q) * 2);
      box(c, [...PAPERS, K.kraft][q % 5], X, Y, 1, 3);
    }
    if (busy)
      for (let q = 0; q < 26; q++) {
        const late = q * 17;
        if (age < late) continue;
        const Y = bin.y - 2 + ((age - late) / 1_000) * 78;
        if (Y > bin.y + 14) continue;
        const X = x + 4 + Math.floor(h2(q, 11, 2) * 33) + Math.round(Math.sin(Y / 3 + q));
        box(c, PAPERS[q % 4], X, Math.floor(Y), 1, 4);
      }
    c.drawImage(this.art.shredder, x + shake, y);
    box(c, busy ? K.gold : "#5b2020", x + 32 + shake, y + 23, 3, 3);
    this.counter(c, s.shredded, x + 37 + shake, y + 14, K.lampRed);
  }
}
