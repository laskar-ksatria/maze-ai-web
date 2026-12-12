/**
 * Kebun Farm AI yang sedang disiarkan backend. Semua keadaan (waktu, tanaman, robot, kebutuhan,
 * keputusan model) datang dari SSE; di sini hanya disimpan dan dihaluskan untuk digambar.
 * Satu-satunya yang dibuat di browser adalah hiasan: ayam, sapi, dan ikan yang berjalan-jalan.
 *
 * Aturan sinkronnya satu: setiap event `snapshot` mengganti seluruh keadaan.
 */
import {
  BAG,
  BEDS,
  COLS,
  DAY_MS,
  DAY_OFFSET,
  DEFAULT_SEED,
  FEED,
  PENS,
  ROWS,
  TANK,
  tileAt,
  type CropType,
  type Dir,
  type Edges,
  type Pt,
} from "@/lib/farm/layout";
import {
  FARM_EVENTS,
  FARM_STREAM_URL,
  farmErrorCode,
  isFarmSnapshot,
  routeCells,
  type CropInfo,
  type DaySummary,
  type Decision,
  type FarmEventName,
  type FarmEvents,
  type FarmSnapshotData,
  type FarmTime,
  type FeederName,
  type Need,
  type RobotInfo,
  type Stats,
  type Tool,
} from "@/lib/farm/api";
import { rng } from "@/lib/farm/noise";

/* ── keadaan yang digambar ─────────────────────────────────────────────── */

export type Crop = CropInfo & { bed: CropType; /** sisi bedeng yang berbatasan dengan bukan-tanah */ e: Edges };
export type Feeder = { name: FeederName; x: number; y: number; full: boolean };
export type CritterKind = "chicken" | "cow" | "fish";
export type Critter = {
  kind: CritterKind;
  x: number;
  y: number;
  fx: number;
  fy: number;
  t0: number;
  dur: number;
  next: number;
  flip: boolean;
};
export type Robot = RobotInfo & {
  x: number;
  y: number;
  dir: Dir;
  /** langkah dari backend yang belum dianimasikan */
  steps: Pt[];
  mv: { from: Pt; to: Pt; t0: number; dur: number } | null;
  /** sisa rute, digambar sebagai titik */
  path: Pt[];
  goal: { tool: Tool; x: number; y: number } | null;
  /** t0 null = menunggu robot sampai */
  act: { tool: Tool; dur: number; t0: number | null } | null;
};

/** Backend mengirim satu langkah tiap ±200 ms. */
const STEP_MS = 200;
/** Tertinggal lebih dari ini (tab sempat tertutup, sambung ulang): langsung lompat. */
const MAX_LAG = 6;

/* ── untuk React ───────────────────────────────────────────────────────── */

export type FarmLink = "off" | "connecting" | "live" | "reconnecting" | "down";
export type Job = "water" | "sow" | "harvest" | "feed";
export type LogEntry = { id: number; day: number; clock: string } & (
  | { kind: "decision"; d: Decision }
  | { kind: "day"; s: DaySummary }
);

export type FarmView = {
  link: FarmLink;
  /** pesan untuk pengunjung bila kebun tidak bisa ditonton */
  problem: string | null;
  ready: boolean;
  paused: boolean;
  time: FarmTime;
  /** posisi waktu dalam sehari, 0..100 */
  dayPct: number;
  robot: RobotInfo & Pick<Robot, "x" | "y">;
  needs: (Need & { job: Job; pct: number })[];
  stats: Stats;
  decision: Decision | null;
  now: string;
  grid: number[][];
  target: Pt | null;
  log: readonly LogEntry[];
};

export const ROBOT_CODE = 9;
const CROP_CODE: Record<CropType, number> = { corn: 2, wheat: 3 };
const NO_STATS: Stats = { water: 0, sow: 0, harvest: 0, feed: 0, refill_water: 0, deposit: 0, sleep: 0, wait: 0 };
const START: FarmTime = { T: 0, day: 1, clock: "07:40", phase: "morning", bedtime: false };
const MAX_LOG = 80;
const JOBS = new Set<string>(["water", "sow", "harvest", "feed"]);

const tod = (T: number) => (T + DAY_OFFSET) % DAY_MS;

export const FARM_SERVER_VIEW: FarmView = {
  link: "off",
  problem: null,
  ready: false,
  paused: false,
  time: START,
  dayPct: (tod(0) / DAY_MS) * 100,
  robot: { x: 3, y: 4, tank: TANK, feed: FEED, bag: 0, mode: "think", inside: false },
  needs: [],
  stats: NO_STATS,
  decision: null,
  now: "Connecting to the farm…",
  grid: [],
  target: null,
  log: [],
};

const PROBLEMS: Record<string, string> = {
  farm_disabled: "The farm is closed right now. Come back later.",
  farm_not_found: "The shared farm isn't running right now.",
  farm_starting: "The farm is just waking up. Trying again in a moment.",
  rate_limited: "Too many visitors at once. Trying again in a moment.",
  network: "Couldn't reach the farm. Check your connection.",
  upstream_unreachable: "The farm server isn't answering right now. Trying again in a moment.",
  upstream_timeout: "The farm server isn't answering right now. Trying again in a moment.",
};

/* ── koneksi ───────────────────────────────────────────────────────────── */

/** `clock` datang tiap detik, jadi 10 detik sunyi berarti koneksinya mati. */
const SILENCE_MS = 10_000;
const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];
const CLOSED_RETRY_MS = 60_000;
/** Sambung ulang biasa (proxy memutus tiap 5 menit) selesai sebelum ini, jadi tidak perlu ditampilkan. */
const QUIET_RECONNECT_MS = 4_000;

const dirOf = (dx: number, dy: number): Dir =>
  Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down";

function emptyBeds(): Crop[] {
  const soil = (x: number, y: number) => tileAt(x, y) === "soil";
  return BEDS.flatMap(([a, b, bed]) =>
    [a, b].flatMap((y) =>
      Array.from({ length: 8 }, (_, i): Crop => {
        const x = i + 2;
        const e = { n: !soil(x, y - 1), s: !soil(x, y + 1), w: !soil(x - 1, y), e: !soil(x + 1, y) };
        return { x, y, bed, type: null, stage: 0, wet: false, e };
      }),
    ),
  );
}

export class FarmStore {
  readonly seed = DEFAULT_SEED;
  /** false sampai snapshot pertama: peta digambar tanpa robot dan tanaman */
  ready = false;
  /** jam animasi lokal (ms), hanya maju selama section terlihat */
  now = 0;
  crops: Crop[] = emptyBeds();
  feeders: Feeder[] = [];
  critters: Critter[] = [];
  robot: Robot = {
    x: 3, y: 4, tank: TANK, feed: FEED, bag: 0, mode: "think", inside: false,
    dir: "down", steps: [], mv: null, path: [], goal: null, act: null,
  };

  private map: number[][] = [];
  private time = START;
  /** kapan `time.T` diterima, supaya cahaya siang-malam bergerak halus di antara event `clock` */
  private timeAt = 0;
  private paused = false;
  private needs: Need[] = [];
  private stats = NO_STATS;
  private decision: Decision | null = null;
  private log: LogEntry[] = [];
  private logId = 0;
  /** aksi yang sedang dikerjakan di backend, dihitung ke statistik begitu selesai */
  private working: Tool | null = null;
  private rand = rng(DEFAULT_SEED * 7919 + 11);

  private link: FarmLink = "off";
  private problem: string | null = null;
  private es: EventSource | null = null;
  private wanted = false;
  private fails = 0;
  private silence: ReturnType<typeof setTimeout> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  private subs = new Set<() => void>();
  private view = FARM_SERVER_VIEW;
  private queued = false;

  constructor() {
    const free = (kind: CritterKind) => {
      for (;;) {
        const x = Math.floor(this.rand() * COLS);
        const y = Math.floor(this.rand() * ROWS);
        if (this.roams(kind, x, y) && !this.critters.some((c) => c.x === x && c.y === y)) return [x, y];
      }
    };
    for (const [kind, n] of [["chicken", 4], ["cow", 3], ["fish", 4]] as const)
      for (let i = 0; i < n; i++) {
        const [x, y] = free(kind);
        this.critters.push({ kind, x, y, fx: x, fy: y, t0: 0, dur: 1, next: this.rand() * 2000, flip: this.rand() < 0.5 });
      }
  }

  /* ── store ── */

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  };
  getSnapshot = () => this.view;

  /** Digabung per ±50 ms: saat sambung ulang, ratusan event bisa datang sekaligus. */
  private publish() {
    if (this.queued) return;
    this.queued = true;
    setTimeout(() => {
      this.queued = false;
      this.view = this.makeView();
      for (const fn of this.subs) fn();
    }, 50);
  }

  /* ── stream ── */

  /** Mulai menonton. Backend menjeda kebun bila tidak ada penonton, jadi panggil hanya saat perlu. */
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
    const es = new EventSource(FARM_STREAM_URL);
    this.es = es;
    this.listen();
    for (const name of FARM_EVENTS) {
      es.addEventListener(name, (e) => {
        if (this.es !== es) return;
        let data: unknown;
        try {
          data = JSON.parse((e as MessageEvent<string>).data);
        } catch {
          return;
        }
        if (!data || typeof data !== "object") return;
        this.receive(name, data);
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
    const code = await farmErrorCode();
    if (!this.wanted || this.es || this.fails !== n) return;
    const closed = code === "farm_disabled";
    if (closed || n >= 3) {
      this.link = "down";
      this.problem = (code && PROBLEMS[code]) ?? "The live view of the farm keeps dropping. Trying again in a moment.";
    }
    this.retryTimer = setTimeout(() => this.connect(), closed ? CLOSED_RETRY_MS : RETRY_MS[Math.min(n, RETRY_MS.length) - 1]);
    this.publish();
  }

  private receive(name: FarmEventName, data: object) {
    // event yang menyusul sebelum snapshot pertama tidak punya keadaan untuk diubah
    if (name !== "snapshot" && !this.ready) return;
    if (name === "snapshot" && !isFarmSnapshot(data)) {
      void this.failed();
      return;
    }
    this.listen();
    clearTimeout(this.noticeTimer);
    this.noticeTimer = undefined;
    this.link = "live";
    this.problem = null;
    this.fails = 0;
    this.apply(name, data);
    this.publish();
  }

  private apply(name: FarmEventName, data: object) {
    const R = this.robot;
    switch (name) {
      case "snapshot":
        this.load(data as FarmSnapshotData);
        break;
      case "clock":
        this.setTime(data as FarmTime);
        break;
      case "thinking":
        break; // mode robot sudah `think`, itu yang menampilkan gelembung berpikir
      case "decision": {
        const d = data as Decision;
        this.decide(d);
        const [x, y] = this.cell();
        R.path = routeCells(x, y, d.route);
        R.goal = d.target && { tool: d.tool, ...d.target };
        break;
      }
      case "step": {
        const { x, y } = data as FarmEvents["step"];
        R.steps.push([x, y]);
        break;
      }
      case "act": {
        const { tool, target, dur_ms } = data as FarmEvents["act"];
        this.working = tool;
        R.act = { tool, dur: dur_ms, t0: null };
        if (target) R.goal = { tool, ...target };
        break;
      }
      case "crop": {
        const c = data as CropInfo;
        const old = this.crops.find((o) => o.x === c.x && o.y === c.y);
        if (old) Object.assign(old, { type: c.type, stage: c.stage, wet: c.wet });
        break;
      }
      case "feeder": {
        const { name: who, full } = data as FarmEvents["feeder"];
        const f = this.feeders.find((o) => o.name === who);
        if (f) f.full = full;
        break;
      }
      case "robot": {
        const { tank, feed, bag, mode, inside } = data as RobotInfo;
        if (this.working && mode !== "act") {
          this.stats = { ...this.stats, [this.working]: this.stats[this.working] + 1 };
          this.working = null;
        }
        Object.assign(R, { tank, feed, bag, mode, inside });
        break;
      }
      case "needs":
        this.needs = data as Need[];
        break;
      case "day_end": {
        const s = data as DaySummary;
        this.stats = NO_STATS;
        this.write({ kind: "day", s, day: s.day });
        break;
      }
      case "paused":
        this.paused = true;
        break;
      case "resumed":
        this.paused = false;
        this.timeAt = performance.now();
        break;
    }
  }

  private load(s: FarmSnapshotData) {
    // kebun di-reset: waktunya mundur, jadi log lama bukan milik kebun ini
    if (this.ready && s.time.T < this.time.T - 5_000) this.log = [];
    this.ready = true;
    this.paused = s.status === "paused";
    this.map = s.map;
    this.setTime(s.time);
    const at = new Map(s.crops.map((c) => [c.y * COLS + c.x, c]));
    this.crops = emptyBeds().map((b) => {
      const c = at.get(b.y * COLS + b.x);
      return c ? { ...b, bed: c.bed, type: c.type, stage: c.stage, wet: c.wet } : b;
    });
    this.feeders = s.feeders.map((f) => ({ ...f }));
    this.needs = s.needs;
    this.stats = { ...NO_STATS, ...s.stats_today };
    const { x, y, tank, feed, bag, mode, inside } = s.robot;
    const d = s.decision;
    // tersambung di tengah pekerjaan: event `act`-nya sudah lewat, hasilnya belum dihitung
    this.working = mode === "act" && d ? d.tool : null;
    const busy = mode === "walk" || mode === "act";
    this.robot = {
      x, y, tank, feed, bag, mode, inside,
      dir: "down", steps: [], mv: null, path: [], act: null,
      goal: busy && d?.target ? { tool: d.tool, ...d.target } : null,
    };
    if (d) this.decide(d);
    else this.decision = null;
  }

  private setTime(t: FarmTime) {
    this.time = t;
    this.timeAt = performance.now();
  }

  private decide(d: Decision) {
    this.decision = d;
    // sambung ulang dengan snapshot membawa keputusan yang mungkin sudah dicatat
    const last = this.log.findLast((l) => l.kind === "decision");
    if (last?.kind === "decision" && last.d.call === d.call) return;
    this.write({ kind: "decision", d, day: this.time.day });
  }

  private write(e: { kind: "decision"; d: Decision; day: number } | { kind: "day"; s: DaySummary; day: number }) {
    this.log = [...this.log.slice(1 - MAX_LOG), { id: ++this.logId, clock: this.time.clock, ...e }];
  }

  /* ── waktu ── */

  /** Waktu dalam sehari (ms), dihaluskan di antara event `clock`. */
  tod() {
    const ahead = this.paused || !this.ready ? 0 : Math.min(1_500, performance.now() - this.timeAt);
    return tod(this.time.T + ahead);
  }
  phase() {
    return this.time.phase;
  }

  /* ── animasi (tiap frame selama section terlihat) ── */

  advance(dt: number) {
    this.now += dt;
    this.walk();
    this.roam();
  }

  /** Sel robot menurut backend, setelah semua langkah yang belum dianimasikan. */
  private cell(): Pt {
    const R = this.robot;
    return R.steps.at(-1) ?? R.mv?.to ?? [R.x, R.y];
  }

  private walk() {
    const R = this.robot;
    let start = this.now;
    if (R.mv && this.now - R.mv.t0 >= R.mv.dur) {
      [R.x, R.y] = R.mv.to;
      // langkah berikutnya menyambung tanpa jeda satu frame
      start = Math.max(R.mv.t0 + R.mv.dur, this.now - 50);
      R.mv = null;
    }
    if (R.mv) return;
    if (R.steps.length > MAX_LAG) {
      [R.x, R.y] = R.steps.at(-1)!;
      R.steps = [];
      R.path = [];
    }
    const to = R.steps.shift();
    if (to) {
      const i = R.path.findIndex(([x, y]) => x === to[0] && y === to[1]);
      if (i >= 0) R.path = R.path.slice(i + 1);
      const dx = to[0] - R.x;
      const dy = to[1] - R.y;
      if (dx || dy) R.dir = dirOf(dx, dy);
      if (Math.abs(dx) + Math.abs(dy) > 1) [R.x, R.y] = to;
      else R.mv = { from: [R.x, R.y], to, t0: start, dur: R.steps.length > 1 ? STEP_MS * 0.6 : STEP_MS };
      return;
    }
    if (R.act) {
      if (R.act.t0 === null) {
        R.act.t0 = this.now;
        R.path = [];
        if (R.goal) R.dir = dirOf(R.goal.x - R.x, R.goal.y - R.y);
      } else if (this.now - R.act.t0 >= R.act.dur) R.act = null;
      return;
    }
    // tugas selesai, atau dibatalkan karena hari mulai gelap
    if (R.goal && (R.mode === "think" || R.mode === "sleep")) {
      R.goal = null;
      R.path = [];
    }
  }

  private roams(kind: CritterKind, x: number, y: number) {
    if (kind === "fish") return tileAt(x, y) === "water";
    const [x0, y0, x1, y1] = PENS[kind];
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  }

  private roam() {
    if (this.time.phase === "night") return;
    for (const c of this.critters) {
      if (this.now < c.next) continue;
      c.fx = c.x;
      c.fy = c.y;
      const opts = ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as Pt[])
        .map(([dx, dy]): Pt => [c.x + dx, c.y + dy])
        .filter(([x, y]) => this.roams(c.kind, x, y) && !this.critters.some((o) => o !== c && o.x === x && o.y === y));
      const [x, y] = opts[Math.floor(this.rand() * opts.length)] ?? [c.x, c.y];
      if (x !== c.x) c.flip = x < c.x;
      c.x = x;
      c.y = y;
      c.t0 = this.now;
      c.dur = c.kind === "cow" ? 900 : c.kind === "chicken" ? 350 : 600;
      c.next = this.now + c.dur + 600 + this.rand() * (c.kind === "cow" ? 2900 : 1600);
    }
  }

  /* ── tampilan ── */

  /** Peta medan dari backend, ditambah tanaman, tempat pakan, dan robot. */
  private grid() {
    if (!this.ready) return [];
    const out = this.map.map((r) => [...r]);
    for (const c of this.crops) out[c.y][c.x] = c.type ? CROP_CODE[c.type] * 10 + c.stage * 2 + (c.wet ? 1 : 0) : c.wet ? 11 : 10;
    for (const f of this.feeders) out[f.y][f.x] = f.full ? 8 : 7;
    const [x, y] = this.cell();
    if (!this.robot.inside) out[y][x] = ROBOT_CODE;
    return out;
  }

  private title() {
    const R = this.robot;
    const d = this.decision;
    if (!this.ready) return FARM_SERVER_VIEW.now;
    if (R.mode === "sleep" || R.inside) return "Sleeping at home";
    if (R.mode === "think" || !d) return d?.tool === "wait" ? "All done, waiting" : "Choosing the next job…";
    const crop = d.target && this.crops.find((c) => c.x === d.target!.x && c.y === d.target!.y);
    const who = d.target && this.feeders.find((f) => f.x === d.target!.x && f.y === d.target!.y);
    const at = d.target ? ` (${d.target.x},${d.target.y})` : "";
    const going = R.mode === "walk";
    switch (d.tool) {
      case "water":
        return going ? `Off to water ${crop?.bed ?? "crops"}${at}` : `Watering ${crop?.bed ?? "crops"}`;
      case "sow":
        return going ? `Off to sow ${crop?.bed ?? "seeds"}${at}` : `Sowing ${crop?.bed ?? "seeds"}`;
      case "harvest":
        return going ? `Off to harvest ${crop?.bed ?? "crops"}${at}` : `Harvesting ${crop?.bed ?? "crops"}`;
      case "feed":
        return going ? `Off to feed the ${who?.name ?? "animals"}` : `Feeding the ${who?.name ?? "animals"}`;
      case "refill_water":
        return going ? "Off to the well" : "Refilling water at the well";
      case "deposit":
        return going ? "Off to the barn" : "Emptying the basket, grabbing feed";
      case "sleep":
        return "Heading home to sleep";
      case "wait":
        return "All done, waiting";
    }
  }

  private makeView(): FarmView {
    const R = this.robot;
    const [x, y] = this.cell();
    const max = Math.max(1, ...this.needs.map((n) => n.score));
    const goal = this.decision?.target;
    return {
      link: this.link,
      problem: this.problem,
      ready: this.ready,
      paused: this.paused,
      time: this.time,
      dayPct: (tod(this.time.T) / DAY_MS) * 100,
      robot: { x, y, tank: R.tank, feed: R.feed, bag: R.bag, mode: R.mode, inside: R.inside },
      needs: this.needs.slice(0, 5).map((n) => {
        const verb = n.label.split(" ", 1)[0];
        return { ...n, job: JOBS.has(verb) ? (verb as Job) : "water", pct: (n.score / max) * 100 };
      }),
      stats: this.stats,
      decision: this.decision,
      now: this.title(),
      grid: this.grid(),
      target: goal && (R.mode === "walk" || R.mode === "act") ? [goal.x, goal.y] : null,
      log: this.log,
    };
  }
}

/**
 * Teks yang dibaca model, dibangun dari keadaan sekarang. Formatnya harus sama dengan
 * `state_prompt()` di backend (src/farm/prompt.rs); model dilatih dengan kalimat persis ini.
 */
export function modelPrompt({ robot: r, time: t, needs }: FarmView) {
  return [
    `Robot at (${r.x},${r.y}). Water ${r.tank}/${TANK}, feed ${r.feed}/${FEED}, basket ${r.bag}/${BAG}. Day ${t.day}, ${t.clock}, ${t.phase}.`,
    ...(t.bedtime ? ["It is getting dark: time to go home."] : []),
    ...(needs.length
      ? ["Needs (score = seconds waiting x weight):", ...needs.map((n, i) => `  ${i + 1}. ${n.label}, score ${n.score.toFixed(1)}`)]
      : ["Needs: none."]),
  ].join("\n");
}

/** `water(x=5, y=8, route='left 5, up 3')`, bentuk jawaban model. */
export function toolCall({ tool, target, route }: Decision) {
  const at = target && JOBS.has(tool) ? `x=${target.x}, y=${target.y}, ` : "";
  return tool === "wait" ? "wait()" : `${tool}(${at}route='${route}')`;
}

let farm: FarmStore | null = null;
export function getFarm() {
  return (farm ??= new FarmStore());
}
