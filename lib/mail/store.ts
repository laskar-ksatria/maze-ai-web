/**
 * Ban berjalan Mail AI yang sedang disiarkan backend (modul `post`). Semua isi surat, hasil model,
 * antrian, dan statistik datang dari SSE lewat lib/post/api.ts; di sini hanya disimpan dan
 * diterjemahkan menjadi adegan: datang, dibaca kata demi kata, dicap, lalu pergi.
 *
 * Aturan sinkronnya satu: setiap event `snapshot` mengganti seluruh keadaan.
 */
import { forgetSession } from "@/lib/maze/api";
import {
  POST_EVENTS,
  POST_STREAM_URL,
  PostError,
  cancelMessage,
  msPerWord,
  postErrorCode,
  sendMessage,
  type Category,
  type PostEventName,
  type PostEvents,
  type PostItem,
  type PostSnapshot,
  type PostStats,
} from "@/lib/post/api";

/* ── adegan satu surat ─────────────────────────────────────────────────── */

export type Phase = "wait" | "arrive" | "read" | "verdict" | "leave";
/** surat meluncur ke pemindai (sama dengan --animate-paper-in) */
export const ARRIVE_MS = 600;
/** surat pergi ke kotak masuk atau mesin penghancur, tepat habis bersama `display_ms` */
export const LEAVE_MS = 1_000;
/** jeda setelah kata terakhir: jarum ragu sebentar sebelum cap jatuh */
const PAUSE_MS = 300;

type Moment = { phase: Phase; /** ms sejak fase mulai */ t: number; /** kata yang sudah dibaca */ read: number };

function momentAt(item: PostItem | null, elapsed: number, still: boolean): Moment {
  if (!item) return { phase: "wait", t: 0, read: 0 };
  const n = item.words;
  if (elapsed >= item.display_ms) return { phase: "wait", t: elapsed - item.display_ms, read: n };
  // reduced motion: langsung tampil lengkap dengan hasilnya, tanpa adegan
  if (still) return { phase: "verdict", t: elapsed, read: n };
  const leave = item.display_ms - LEAVE_MS;
  if (elapsed >= leave) return { phase: "leave", t: elapsed - leave, read: n };
  if (elapsed < ARRIVE_MS) return { phase: "arrive", t: elapsed, read: 0 };
  const t = elapsed - ARRIVE_MS;
  const per = msPerWord(item);
  const stamp = n * per + PAUSE_MS;
  if (t < stamp) return { phase: "read", t, read: Math.min(n, Math.floor(t / per) + 1) };
  return { phase: "verdict", t: t - stamp, read: n };
}

/* ── untuk React ───────────────────────────────────────────────────────── */

export type MailLink = "off" | "connecting" | "live" | "reconnecting" | "down";
/** Surat milik pengunjung ini yang belum tampil. `position` 0 = sudah diambil robot. */
export type Waiting = { id: string; text: string; position: number };

export type MailView = {
  link: MailLink;
  /** pesan untuk pengunjung bila ban tidak bisa ditonton */
  problem: string | null;
  ready: boolean;
  item: PostItem | null;
  /** surat di pemindai ditulis pengunjung ini */
  isMine: boolean;
  phase: Phase;
  read: number;
  /** id surat pengunjung yang menunggu, terdepan dulu */
  queue: readonly string[];
  /** sudah selesai disortir, terbaru dulu */
  history: readonly PostItem[];
  /** id semua surat milik pengunjung ini */
  mine: ReadonlySet<string>;
  waiting: readonly Waiting[];
  /** sudah mendarat; surat yang masih di ban belum dihitung */
  inbox: number;
  shredded: number;
  scored: number;
  correct: number;
  threshold: number;
  limits: PostSnapshot["limits"];
};

const NO_STATS: PostStats = {
  since: "",
  items: 0,
  user_items: 0,
  by_source: { model: 0, fallback: 0, mock: 0 },
  random_scored: 0,
  random_correct: 0,
  random_accuracy: null,
  spam_shredded: 0,
  ham_delivered: 0,
  avg_latency_ms: null,
};
const MAX_HISTORY = 60;

export const MAIL_SERVER_VIEW: MailView = {
  link: "off",
  problem: null,
  ready: false,
  item: null,
  isMine: false,
  phase: "wait",
  read: 0,
  queue: [],
  history: [],
  mine: new Set(),
  waiting: [],
  inbox: 0,
  shredded: 0,
  scored: 0,
  correct: 0,
  threshold: 0.78,
  limits: { max_chars: 280, cooldown_sec: 10, max_pending: 2 },
};

/* ── koneksi ───────────────────────────────────────────────────────────── */

const PROBLEMS: Record<string, string> = {
  post_disabled: "The mailroom is closed right now. Come back later.",
  // backend yang belum memuat modul `post`
  not_found: "The mailroom hasn't opened on this server yet.",
  shutting_down: "The mailroom is restarting. Trying again in a moment.",
  rate_limited: "Too many visitors at once. Trying again in a moment.",
  network: "Couldn't reach the mailroom. Check your connection.",
  upstream_unreachable: "The mail server isn't answering right now. Trying again in a moment.",
  upstream_timeout: "The mail server isn't answering right now. Trying again in a moment.",
};
/** Tidak akan sembuh dalam hitungan detik, jadi dicoba lagi pelan-pelan. */
const CLOSED = new Set(["post_disabled", "not_found"]);

/** Event hanya datang saat surat berganti: sunyi ±16 detik itu normal (panduan bagian 7). */
const SILENCE_MS = 35_000;
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];
const CLOSED_RETRY_MS = 60_000;
/** Sambung ulang biasa (proxy memutus tiap 5 menit) selesai sebelum ini, jadi tidak perlu ditampilkan. */
const QUIET_RECONNECT_MS = 4_000;
/** Surat sendiri yang hilang dari antrian selama ini tanpa pernah tampil berarti dibuang server. */
const LOST_MS = 20_000;

export class MailStore {
  /** reduced motion */
  still = false;

  private link: MailLink = "off";
  private problem: string | null = null;
  private ready = false;
  private item: PostItem | null = null;
  /** performance.now() saat surat sekarang mulai tampil; jam server tidak dipakai */
  private since = 0;
  private queue: string[] = [];
  private history: PostItem[] = [];
  private stats = NO_STATS;
  private threshold = MAIL_SERVER_VIEW.threshold;
  private limits = MAIL_SERVER_VIEW.limits;
  private mine: ReadonlySet<string> = MAIL_SERVER_VIEW.mine;
  /** `gone` = kapan id-nya hilang dari antrian */
  private pending: { id: string; text: string; gone: number | null }[] = [];

  private es: EventSource | null = null;
  private wanted = false;
  private fails = 0;
  private silence: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  private view = MAIL_SERVER_VIEW;
  private subs = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  };
  getSnapshot = () => this.view;

  private publish() {
    this.view = this.makeView();
    for (const fn of this.subs) fn();
  }

  /* ── stream ── */

  /** Mulai menonton. Tanpa penonton ban berhenti dan model tidak dipanggil, jadi panggil hanya saat perlu. */
  open() {
    this.wanted = true;
    if (!this.es && this.retryTimer === undefined) this.connect();
  }
  close() {
    this.wanted = false;
    this.drop();
    this.fails = 0;
    this.problem = null;
    this.link = "off";
    this.publish();
  }
  /** Tombol "Try again". */
  retry() {
    this.drop();
    this.fails = 0;
    this.problem = null;
    this.wanted = true;
    this.connect();
  }

  private drop() {
    clearTimeout(this.silence);
    clearTimeout(this.retryTimer);
    clearTimeout(this.noticeTimer);
    this.retryTimer = undefined;
    this.noticeTimer = undefined;
    this.es?.close();
    this.es = null;
  }

  private connect() {
    this.drop();
    this.link = this.ready ? "reconnecting" : "connecting";
    const es = new EventSource(POST_STREAM_URL);
    this.es = es;
    this.listen();
    for (const name of POST_EVENTS) {
      es.addEventListener(name, (e) => {
        if (this.es !== es) return;
        let data: unknown;
        try {
          data = JSON.parse((e as MessageEvent<string>).data);
        } catch {
          return;
        }
        if (data && typeof data === "object") this.receive(name, data);
      });
    }
    es.onerror = () => {
      if (this.es !== es) return;
      if (es.readyState === EventSource.CLOSED) void this.failed();
      else
        // browser menyambung ulang sendiri dengan Last-Event-ID dan menerima event yang terlewat
        this.noticeTimer ??= setTimeout(() => {
          this.link = this.ready ? "reconnecting" : "connecting";
          this.publish();
        }, QUIET_RECONNECT_MS);
    };
    this.publish();
  }

  private listen() {
    clearTimeout(this.silence);
    this.silence = setTimeout(() => void this.failed(), SILENCE_MS);
  }

  private async failed() {
    this.drop();
    this.link = this.ready ? "reconnecting" : "connecting";
    this.publish();
    const n = ++this.fails;
    const code = await postErrorCode();
    if (!this.wanted || this.es || this.fails !== n) return;
    const closed = code !== null && CLOSED.has(code);
    if (closed || n >= 3) {
      this.link = "down";
      this.problem = (code && PROBLEMS[code]) ?? "The live view of the belt keeps dropping. Trying again in a moment.";
    }
    this.retryTimer = setTimeout(() => this.connect(), closed ? CLOSED_RETRY_MS : RETRY_MS[Math.min(n, RETRY_MS.length) - 1]);
    this.publish();
  }

  private receive(name: PostEventName, data: object) {
    // event yang menyusul sebelum snapshot pertama tidak punya keadaan untuk diubah
    if (name !== "snapshot" && !this.ready) return;
    this.listen();
    clearTimeout(this.noticeTimer);
    this.noticeTimer = undefined;
    this.link = "live";
    this.problem = null;
    this.fails = 0;
    this.apply(name, data);
    this.settle();
    this.publish();
  }

  private apply(name: PostEventName, data: object) {
    switch (name) {
      case "snapshot": {
        const s = data as PostSnapshot;
        this.ready = true;
        this.threshold = s.threshold;
        this.limits = s.limits;
        this.queue = s.queue.ids;
        this.history = s.history;
        this.stats = s.stats;
        this.item = s.current;
        this.since = performance.now() - (s.current?.elapsed_ms ?? 0);
        break;
      }
      case "item": {
        const next = data as PostItem;
        // sambung ulang bisa mengirim item yang sudah ada di snapshot
        if (next.seq <= (this.item?.seq ?? this.history[0]?.seq ?? -1)) break;
        this.retire();
        this.item = next;
        this.since = performance.now();
        // event `stats` menyusul sesaat lagi: tambah sendiri dulu supaya angkanya tidak sempat turun
        const spam = next.result.verdict === "spam" ? 1 : 0;
        this.stats = {
          ...this.stats,
          spam_shredded: this.stats.spam_shredded + spam,
          ham_delivered: this.stats.ham_delivered + 1 - spam,
        };
        break;
      }
      case "queue":
        this.queue = (data as PostEvents["queue"]).ids;
        break;
      case "stats":
        this.stats = data as PostStats;
        break;
      case "paused":
        this.retire();
        break;
      case "purge":
        // admin menghapus pesan yang terlanjur tampil: hilang dari layar saat itu juga
        this.item = null;
        this.history = [];
        break;
      case "resumed":
        break;
    }
  }

  private retire() {
    if (this.item) this.history = [this.item, ...this.history].slice(0, MAX_HISTORY);
    this.item = null;
  }

  /** Cocokkan surat pengunjung ini dengan antrian dan surat yang sudah tampil. */
  private settle() {
    const now = performance.now();
    const seen = new Set([this.item?.id, ...this.history.map((h) => h.id)]);
    this.pending = this.pending
      .map((p) => ({ ...p, gone: this.queue.includes(p.id) ? null : (p.gone ?? now) }))
      .filter((p) => !seen.has(p.id) && (p.gone === null || now - p.gone < LOST_MS));
  }

  /* ── kirim dan batal ── */

  /** Melempar PostError; teksnya untuk pengunjung ada di `sendProblem`. */
  async send(text: string, name: string) {
    try {
      const sent = await sendMessage(text, name);
      this.mine = new Set(this.mine).add(sent.id);
      this.pending = [...this.pending, { id: sent.id, text: text.trim(), gone: null }];
      // event `queue`-nya bisa datang sebelum atau sesudah jawaban ini
      if (!this.queue.includes(sent.id)) this.queue = [...this.queue, sent.id];
      this.settle();
      this.publish();
      return sent;
    } catch (err) {
      // session ditolak: kiriman berikutnya memakai session baru, sama dengan Maze
      if (err instanceof PostError && err.code === "invalid_session") forgetSession();
      throw err;
    }
  }

  /** null = berhasil dibatalkan, selain itu alasan untuk pengunjung. */
  async cancel(id: string): Promise<string | null> {
    try {
      await cancelMessage(id);
    } catch (err) {
      const code = err instanceof PostError ? err.code : "network";
      if (code === "already_processing") return "Too late, the robot is already reading it.";
      if (code !== "message_not_found") return "Couldn't take it back. Try again in a moment.";
      this.forget(id);
      return "That message is no longer in line.";
    }
    this.forget(id);
    return null;
  }
  private forget(id: string) {
    this.pending = this.pending.filter((p) => p.id !== id);
    this.queue = this.queue.filter((q) => q !== id);
    this.publish();
  }

  /* ── waktu ── */

  /** Adegan tepat sekarang, dipakai canvas tiap frame. */
  moment() {
    return momentAt(this.item, performance.now() - this.since, this.still);
  }

  /** Dipanggil tiap frame selama section terlihat; React hanya diberi tahu saat ada yang berganti. */
  advance() {
    const m = this.moment();
    if (m.phase !== this.view.phase || m.read !== this.view.read) this.publish();
  }

  private makeView(): MailView {
    const { item, stats: s } = this;
    const m = this.moment();
    // server menghitung surat begitu mulai tampil; di layar baru dihitung setelah mendarat
    const air = item && m.phase !== "wait" ? item : null;
    const spam = air?.result.verdict === "spam" ? 1 : 0;
    const judged = air?.truth && air.result.source === "model" ? air.truth : null;
    return {
      link: this.link,
      problem: this.problem,
      ready: this.ready,
      item,
      isMine: !!item && this.mine.has(item.id),
      phase: m.phase,
      read: m.read,
      queue: this.queue,
      history: this.history,
      mine: this.mine,
      waiting: this.pending.map(({ id, text }) => ({ id, text, position: this.queue.indexOf(id) + 1 })),
      inbox: Math.max(0, s.ham_delivered - (air ? 1 - spam : 0)),
      shredded: Math.max(0, s.spam_shredded - spam),
      scored: Math.max(0, s.random_scored - (judged ? 1 : 0)),
      correct: Math.max(0, s.random_correct - (judged && judged.label === air?.result.verdict ? 1 : 0)),
      threshold: this.threshold,
      limits: this.limits,
    };
  }
}

let mail: MailStore | null = null;
export function getMail() {
  return (mail ??= new MailStore());
}

/* ── teks untuk pengunjung ─────────────────────────────────────────────── */

const SEND_PROBLEMS: Record<string, string> = {
  bad_request: "The message couldn't be read.",
  bad_text: "The message contains characters that aren't allowed.",
  empty: "Write a message first.",
  too_long: "Keep it under 280 characters.",
  invalid_session: "Your browser session was rejected. Send it once more.",
  message_rejected: "That message can't be shown here.",
  too_many_pending: "You already have 2 messages in line.",
  queue_full: "The line is full. Try again in a minute.",
  shutting_down: "The mailroom is restarting. Try again in a moment.",
  post_disabled: "The mailroom is closed right now.",
  timeout: "The mail server took too long to answer. Try again.",
};
export const sendProblem = (err: unknown) =>
  (err instanceof PostError &&
    (err.code === "rate_limited" ? `Wait ${err.retryAfterSec ?? "a few"} seconds before sending another.` : SEND_PROBLEMS[err.code])) ||
  "Couldn't reach the mailroom. Try again in a moment.";

/** Nama kategori dari backend berbahasa Indonesia, sedangkan situs ini berbahasa Inggris. */
export const CATEGORY: Record<Category, string> = {
  scam: "scam",
  phishing: "phishing",
  promo: "advert",
  gambling: "gambling",
  loan: "loan offer",
  none: "safe",
};
export const kindOf = ({ result }: PostItem) => (result.category ? CATEGORY[result.category] : "kind unknown");

/** Nama bawaan backend "Pengunjung-XXXX" ditampilkan dalam bahasa Inggris. */
export const senderOf = ({ origin, name }: PostItem) =>
  origin === "random" ? "Sample letter" : (name?.replace(/^Pengunjung-/, "Visitor-") ?? "Visitor");

/**
 * Peluang untuk dibaca orang. Tidak pernah tepat 0% atau 100%, dan 77,6% tidak dibulatkan menjadi
 * 78% kalau ambangnya 78%: angkanya akan membantah capnya sendiri.
 */
export function percent(p: number | null, threshold?: number) {
  if (p === null) return "?";
  if (p < 0.01) return "<1%";
  if (p > 0.99) return ">99%";
  const whole = Math.round(p * 100);
  if (threshold !== undefined && p < threshold && whole >= Math.round(threshold * 100)) return `${(Math.floor(p * 1000) / 10).toFixed(1)}%`;
  return `${whole}%`;
}

/** Siapa yang memutuskan, dengan jujur: model, atau aturan cadangan beserta alasannya. */
export function sourceText({ source, reason, latency_ms }: PostItem["result"]) {
  if (source === "model") return latency_ms === null ? "model" : `model, ${latency_ms} ms`;
  if (source === "mock") return "practice rule, no model connected";
  if (reason === "timeout") return "backup rule, the model didn't answer in time";
  if (reason === "bad_output") return "backup rule, the model's answer made no sense";
  return "backup rule, the model is offline";
}

export const place = (n: number) => (n === 1 ? "next in line" : `${n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`} in line`);
