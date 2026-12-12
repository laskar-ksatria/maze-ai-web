/**
 * Farm AI: simulasi kebun 24×15 sel yang berjalan di browser (belum ada backend).
 *
 * Tanaman dan ternak memunculkan kebutuhan. Skor = detik menunggu × bobot; AI selalu
 * mengambil skor tertinggi (seri: yang terdekat), mencari rute dengan BFS, berjalan,
 * lalu bekerja. Satu hari 4 menit; saat malam robot pulang dan tidur.
 * Seluruh kebun juga tersedia sebagai grid angka (`grid()`), masukan untuk model nanti.
 */
import { rng, type Rng } from "@/lib/farm/noise";

export const COLS = 24;
export const ROWS = 15;
export const TANK = 6;
export const FEED = 3;
export const BAG = 6;
export const DAY_MS = 240_000;
/** Simulasi dimulai pagi hari, bukan tengah malam. */
const DAY_OFFSET = 40_000;
const NIGHT_AT = 210_000;
const BEDTIME_AT = 198_000;
export const DEFAULT_SEED = 3;

export type Pt = [number, number];
export type Tile =
  | "grass"
  | "path"
  | "fence"
  | "trough"
  | "water"
  | "well"
  | "barn"
  | "door"
  | "tree"
  | "house"
  | "hdoor"
  | "lamp"
  | "hay"
  | "scare"
  | "soil";
export type Dir = "up" | "down" | "left" | "right";
export type Edges = { n: boolean; s: boolean; w: boolean; e: boolean };
export type CropType = "corn" | "wheat";
export type Job = "feed" | "fish" | "water" | "harvest" | "sow";
export type Task = Job | "sleep" | "refill" | "deposit";
export type Phase = "morning" | "day" | "evening" | "night";
export type AnimalKind = "chicken" | "cow" | "fish";

export type Crop = {
  x: number;
  y: number;
  bed: CropType;
  type: CropType | null;
  /** 0 bibit … 3 siap panen */
  stage: number;
  wet: boolean;
  since: number;
  growAt: number;
  /** sisi bedeng yang berbatasan dengan bukan-tanah (untuk tepi tile) */
  e: Edges;
};
export type Feeder = { animal: AnimalKind; job: "feed" | "fish"; x: number; y: number; full: boolean; emptyAt: number; since: number };
export type Animal = {
  kind: AnimalKind;
  x: number;
  y: number;
  fx: number;
  fy: number;
  t0: number;
  dur: number;
  next: number;
  flip: boolean;
  ok: (x: number, y: number) => boolean;
};
export type Need = { job: Job; x: number; y: number; ref: Crop | Feeder; label: string; score: number; dist: number };
export type Goal = { task: Task; x: number; y: number; label: string; ref?: Crop | Feeder };
export type Robot = {
  x: number;
  y: number;
  dir: Dir;
  mode: "think" | "walk" | "act" | "sleep";
  until: number;
  path: Pt[];
  mv: { from: Pt; to: Pt; t0: number; dur: number } | null;
  act: { t0: number; dur: number } | null;
  goal: Goal | null;
  tank: number;
  feed: number;
  bag: number;
  why: string;
  inside: boolean;
};

export const WEIGHT: Record<Job, number> = { feed: 1.5, fish: 1.3, water: 1.2, harvest: 1, sow: 0.6 };
const DURATION: Record<Task, number> = {
  sleep: 600,
  water: 500,
  sow: 500,
  harvest: 500,
  feed: 700,
  fish: 700,
  refill: 800,
  deposit: 800,
};
const STEP_MS = 170;

export const TREES: Pt[] = [
  [13, 1], [15, 2], [17, 1], [19, 2], [21, 1], [23, 2], [23, 6],
  [23, 13], [0, 12], [3, 13], [6, 12], [9, 13], [14, 14], [20, 14],
];
export const LAMPS: Pt[] = [[7, 3], [12, 3], [11, 11], [23, 10]];
export const HAYS: Pt[] = [[5, 1], [6, 1]];
export const SCARECROW: Pt = [0, 6];
export const TROUGHS: Pt[] = [[14, 5], [20, 5]];
const PENS: Record<"chicken" | "cow", [number, number, number, number]> = { chicken: [13, 6, 15, 8], cow: [19, 6, 21, 8] };
export const penAt = (x: number, y: number): "chicken" | "cow" | null =>
  x >= 13 && x <= 15 && y >= 6 && y <= 8 ? "chicken" : x >= 19 && x <= 21 && y >= 6 && y <= 8 ? "cow" : null;

const HOME: Goal = { task: "sleep", x: 9, y: 3, label: "Home" };
const BARN: Goal = { task: "deposit", x: 2, y: 3, label: "Barn" };
const WELL: Goal = { task: "refill", x: 6, y: 2, label: "Well" };
const BEDS: [number, number, CropType][] = [
  [5, 6, "corn"],
  [8, 9, "wheat"],
];

/** Tata letak tetap: sama untuk semua seed. Yang berubah hanya isi tanaman dan ternak. */
function makeLayout(): Tile[][] {
  const b: Tile[][] = Array.from({ length: ROWS }, () => Array<Tile>(COLS).fill("grass"));
  const fill = (x0: number, y0: number, x1: number, y1: number, t: Tile) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b[y][x] = t;
  };
  fill(1, 4, 22, 4, "path");
  fill(1, 7, 10, 7, "path");
  fill(1, 10, 22, 10, "path");
  fill(1, 4, 1, 10, "path");
  fill(10, 4, 10, 10, "path");
  fill(1, 1, 4, 3, "barn");
  b[3][2] = "door";
  b[2][6] = "well";
  fill(8, 1, 11, 3, "house");
  b[3][9] = "hdoor";
  for (const [x, y] of LAMPS) b[y][x] = "lamp";
  for (const [x, y] of HAYS) b[y][x] = "hay";
  b[SCARECROW[1]][SCARECROW[0]] = "scare";
  const fence = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) {
      b[y0][x] = "fence";
      b[y1][x] = "fence";
    }
    for (let y = y0; y <= y1; y++) {
      b[y][x0] = "fence";
      b[y][x1] = "fence";
    }
  };
  fence(12, 5, 16, 9);
  fence(18, 5, 22, 9);
  for (const [x, y] of TROUGHS) b[y][x] = "trough";
  fill(12, 11, 22, 13, "water");
  for (const [x, y] of [[12, 11], [22, 11], [12, 13], [22, 13]] as Pt[]) b[y][x] = "grass";
  for (const [x, y] of TREES) b[y][x] = "tree";
  for (const [a, c] of BEDS) for (const y of [a, c]) for (let x = 2; x <= 9; x++) b[y][x] = "soil";
  return b;
}

export const LAYOUT: readonly (readonly Tile[])[] = makeLayout();
export const tileAt = (x: number, y: number): Tile =>
  x < 0 || y < 0 || x >= COLS || y >= ROWS ? "grass" : LAYOUT[y][x];

const walkable = (x: number, y: number) => {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
  const t = LAYOUT[y][x];
  return t === "grass" || t === "path";
};

const dirOf = (dx: number, dy: number): Dir => (dx > 0 ? "right" : dx < 0 ? "left" : dy > 0 ? "down" : "up");

/** Rute terpendek ke sel di sebelah target (robot bekerja dari samping). null bila tidak terjangkau. */
function bfs(sx: number, sy: number, tx: number, ty: number): Pt[] | null {
  const key = (x: number, y: number) => y * COLS + x;
  const goal = (x: number, y: number) => Math.abs(x - tx) + Math.abs(y - ty) === 1;
  if (goal(sx, sy)) return [];
  const prev = new Map<number, number>([[key(sx, sy), -1]]);
  const q: Pt[] = [[sx, sy]];
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [a, c] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as Pt[]) {
      const X = x + a;
      const Y = y + c;
      const k = key(X, Y);
      if (prev.has(k) || !walkable(X, Y)) continue;
      prev.set(k, key(x, y));
      if (goal(X, Y)) {
        const p: Pt[] = [];
        for (let cur = k; cur !== key(sx, sy); cur = prev.get(cur)!) p.unshift([cur % COLS, Math.floor(cur / COLS)]);
        return p;
      }
      q.push([X, Y]);
    }
  }
  return null;
}

/* ── kode grid untuk model ─────────────────────────────────────────────── */

const CODE: Partial<Record<Tile, number>> = {
  grass: 0,
  path: 1,
  fence: 2,
  water: 3,
  well: 4,
  barn: 5,
  door: 6,
  tree: 12,
  house: 13,
  hdoor: 14,
  lamp: 15,
  hay: 16,
  scare: 16,
};
const CROP_CODE: Record<CropType, number> = { corn: 2, wheat: 3 };
const ANIMAL_CODE: Record<AnimalKind, number> = { chicken: 50, cow: 60, fish: 70 };
export const ROBOT_CODE = 9;

/* ── snapshot untuk React ─────────────────────────────────────────────── */

export type FarmSnapshot = {
  ready: boolean;
  day: number;
  time: string;
  phase: Phase;
  /** posisi waktu dalam sehari, 0..100 */
  dayPct: number;
  paused: boolean;
  fast: boolean;
  seed: number;
  now: { title: string; detail: string; sleeping: boolean };
  water: number;
  feed: number;
  basket: number;
  counts: { watered: number; harvested: number; sown: number; fed: number };
  queue: { job: Job; label: string; score: number; pct: number }[];
  grid: number[][];
  under: number;
  robot: Pt;
  dir: Dir;
  inside: boolean;
  target: Pt | null;
};

export const FARM_SERVER_SNAPSHOT: FarmSnapshot = {
  ready: false,
  day: 1,
  time: "07:40",
  phase: "morning",
  dayPct: (DAY_OFFSET / DAY_MS) * 100,
  paused: false,
  fast: false,
  seed: DEFAULT_SEED,
  now: { title: "Waking up…", detail: "", sleeping: false },
  water: TANK,
  feed: FEED,
  basket: 0,
  counts: { watered: 0, harvested: 0, sown: 0, fed: 0 },
  queue: [],
  grid: [],
  under: 1,
  robot: [3, 4],
  dir: "down",
  inside: false,
  target: null,
};

const PLURAL: Record<AnimalKind, string> = { chicken: "chickens", cow: "cows", fish: "fish" };

const PUBLISH_MS = 200;

export class FarmSim {
  seed = DEFAULT_SEED;
  /** waktu simulasi (ms), berhenti saat dijeda, 4× saat cepat */
  T = 0;
  crops: Crop[] = [];
  feeders: Feeder[] = [];
  animals: Animal[] = [];
  robot!: Robot;
  counts = { watered: 0, harvested: 0, sown: 0, fed: 0 };
  paused = false;
  fast = false;
  /** 5 kebutuhan teratas, diperbarui bersama snapshot */
  top: Need[] = [];

  private r: Rng = rng(0);
  private cropAt = new Map<number, Crop>();
  private sincePublish = 0;
  private subs = new Set<() => void>();
  private snap: FarmSnapshot = FARM_SERVER_SNAPSHOT;

  constructor() {
    this.reset(DEFAULT_SEED);
  }

  /* ── store ── */

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  };
  getSnapshot = () => this.snap;

  private publish() {
    this.sincePublish = 0;
    this.top = this.needs().slice(0, 5);
    this.snap = this.makeSnapshot();
    for (const fn of this.subs) fn();
  }

  /* ── kontrol ── */

  setPaused(p: boolean) {
    this.paused = p;
    this.publish();
  }
  setFast(f: boolean) {
    this.fast = f;
    this.publish();
  }
  /** Kebun baru dengan seed acak. */
  reroll() {
    this.reset(Math.floor(Math.random() * 1e6));
    this.paused = false;
    this.publish();
  }

  /** Dipanggil tiap frame selama section terlihat. */
  advance(dt: number) {
    if (!this.paused) {
      let s = dt * (this.fast ? 4 : 1);
      while (s > 0) {
        const d = Math.min(s, 40);
        this.tick(d);
        s -= d;
      }
    }
    this.sincePublish += dt;
    if (this.sincePublish >= PUBLISH_MS || !this.snap.ready) this.publish();
  }

  private rr(a: number, b: number) {
    return a + this.r() * (b - a);
  }

  reset(seed: number) {
    this.seed = seed;
    const r = (this.r = rng(seed * 7919 + 11));
    this.T = 0;
    this.crops = [];
    this.cropAt.clear();
    for (const [a, c, bed] of BEDS) {
      for (const y of [a, c]) {
        for (let x = 2; x <= 9; x++) {
          const empty = r() < 0.08;
          const stage = Math.floor(r() * 4);
          const wet = !empty && stage < 3 && r() < 0.55;
          const so = (X: number, Y: number) => tileAt(X, Y) === "soil";
          const crop: Crop = {
            x,
            y,
            bed,
            type: empty ? null : bed,
            stage: empty ? 0 : stage,
            wet,
            since: -r() * 8000,
            growAt: wet ? this.rr(1500, 9000) : 0,
            e: { n: !so(x, y - 1), s: !so(x, y + 1), w: !so(x - 1, y), e: !so(x + 1, y) },
          };
          this.crops.push(crop);
          this.cropAt.set(y * COLS + x, crop);
        }
      }
    }
    this.feeders = [
      { animal: "chicken", job: "feed", x: 14, y: 5, full: true, emptyAt: 5000, since: 0 },
      { animal: "cow", job: "feed", x: 20, y: 5, full: true, emptyAt: 13000, since: 0 },
      { animal: "fish", job: "fish", x: 17, y: 11, full: false, emptyAt: 0, since: -3000 },
    ];
    this.animals = [];
    const place = (kind: AnimalKind, ok: Animal["ok"]) => {
      for (let n = 0; n < 300; n++) {
        const x = Math.floor(r() * COLS);
        const y = Math.floor(r() * ROWS);
        if (ok(x, y) && !this.animals.some((a) => a.x === x && a.y === y)) {
          this.animals.push({ kind, x, y, fx: x, fy: y, t0: 0, dur: 1, next: r() * 2000, flip: r() < 0.5, ok });
          return;
        }
      }
    };
    for (const [kind, n] of [["chicken", 4], ["cow", 3]] as const) {
      const [x0, y0, x1, y1] = PENS[kind];
      for (let i = 0; i < n; i++) place(kind, (X, Y) => X >= x0 && X <= x1 && Y >= y0 && Y <= y1);
    }
    for (let i = 0; i < 4; i++) place("fish", (X, Y) => tileAt(X, Y) === "water");
    this.robot = {
      x: 3,
      y: 4,
      dir: "down",
      mode: "think",
      until: 800,
      path: [],
      mv: null,
      act: null,
      goal: null,
      tank: TANK,
      feed: FEED,
      bag: 0,
      why: "",
      inside: false,
    };
    this.counts = { watered: 0, harvested: 0, sown: 0, fed: 0 };
    this.top = [];
  }

  feederAt(x: number, y: number) {
    return this.feeders.find((f) => f.x === x && f.y === y);
  }

  /* ── waktu ── */

  tod() {
    return (this.T + DAY_OFFSET) % DAY_MS;
  }
  dayNum() {
    return Math.floor((this.T + DAY_OFFSET) / DAY_MS) + 1;
  }
  phase(): Phase {
    const t = this.tod();
    return t >= NIGHT_AT ? "night" : t >= 150_000 ? "evening" : t >= 45_000 ? "day" : "morning";
  }
  bedtime() {
    return this.tod() >= BEDTIME_AT;
  }

  /* ── AI ── */

  needs(): Need[] {
    const R = this.robot;
    const out: Need[] = [];
    const add = (job: Job, x: number, y: number, since: number, ref: Crop | Feeder, label: string) =>
      out.push({
        job,
        x,
        y,
        ref,
        label,
        score: Math.max(0, (this.T - since) / 1000) * WEIGHT[job],
        dist: Math.abs(x - R.x) + Math.abs(y - R.y),
      });
    for (const c of this.crops) {
      if (!c.type) add("sow", c.x, c.y, c.since, c, `Sow ${c.bed} (${c.x},${c.y})`);
      else if (c.stage === 3) add("harvest", c.x, c.y, c.since, c, `Harvest ${c.type} (${c.x},${c.y})`);
      else if (!c.wet) add("water", c.x, c.y, c.since, c, `Water ${c.type} (${c.x},${c.y})`);
    }
    for (const f of this.feeders) if (!f.full) add(f.job, f.x, f.y, f.since, f, `Feed the ${PLURAL[f.animal]}`);
    out.sort((a, b) => b.score - a.score || a.dist - b.dist);
    return out;
  }

  private decide() {
    const R = this.robot;
    if (this.bedtime()) {
      const p = bfs(R.x, R.y, HOME.x, HOME.y);
      if (!p) {
        R.until = this.T + 300;
        return;
      }
      R.goal = HOME;
      R.path = p;
      R.mode = "walk";
      R.why = this.phase() === "night" ? "It's night, heading home to sleep" : "Getting dark, heading home";
      return;
    }
    const top = this.needs()[0];
    let g: Goal | null = null;
    let why = "";
    if (R.bag >= BAG) {
      g = BARN;
      why = "Basket full, dropping it off first";
    } else if (top) {
      if (top.job === "water" && R.tank === 0) {
        g = WELL;
        why = `Out of water, refilling for: ${top.label}`;
      } else if ((top.job === "feed" || top.job === "fish") && R.feed === 0) {
        g = BARN;
        why = `Out of feed, fetching some for: ${top.label}`;
      } else {
        g = { task: top.job, x: top.x, y: top.y, label: top.label, ref: top.ref };
        why = `Score ${top.score.toFixed(1)} · most urgent`;
      }
    } else if (R.bag > 0) {
      g = BARN;
      why = "Nothing to do, dropping off the harvest";
    } else if (R.tank < TANK) {
      g = WELL;
      why = "Nothing to do, topping up water";
    }
    if (!g) {
      R.goal = null;
      R.why = "All done, waiting";
      R.until = this.T + 500;
      return;
    }
    const p = bfs(R.x, R.y, g.x, g.y);
    if (!p) {
      R.until = this.T + 300;
      return;
    }
    R.goal = g;
    R.why = why;
    R.path = p;
    R.mode = "walk";
  }

  private applyAct() {
    const R = this.robot;
    const g = R.goal!;
    const T = this.T;
    if (g.task === "sleep") {
      R.inside = true;
      R.dir = "down";
      R.act = null;
      R.goal = null;
      R.path = [];
      R.mode = "sleep";
      return;
    }
    const ref = g.ref;
    if (ref && "stage" in ref) {
      const c = ref;
      if (g.task === "water" && c.type && !c.wet && c.stage < 3) {
        c.wet = true;
        c.growAt = T + this.rr(7000, 11000);
        R.tank--;
        this.counts.watered++;
      }
      if (g.task === "sow" && !c.type) {
        c.type = c.bed;
        c.stage = 0;
        c.wet = false;
        c.since = T;
        this.counts.sown++;
      }
      if (g.task === "harvest" && c.type && c.stage === 3) {
        c.type = null;
        c.stage = 0;
        c.wet = false;
        c.since = T;
        R.bag++;
        this.counts.harvested++;
      }
    } else if (ref && (g.task === "feed" || g.task === "fish") && !ref.full) {
      ref.full = true;
      ref.emptyAt = T + (g.task === "fish" ? this.rr(24000, 32000) : this.rr(18000, 26000));
      R.feed--;
      this.counts.fed++;
    }
    if (g.task === "refill") R.tank = TANK;
    if (g.task === "deposit") {
      R.bag = 0;
      R.feed = FEED;
    }
    R.act = null;
    R.goal = null;
    R.mode = "think";
    R.until = T + 200;
  }

  private tick(dt: number) {
    this.T += dt;
    const T = this.T;
    const R = this.robot;
    const night = this.phase() === "night";
    for (const c of this.crops) {
      if (c.type && c.wet && c.stage < 3 && T >= c.growAt) {
        c.stage++;
        c.wet = false;
        c.since = T;
      }
    }
    for (const f of this.feeders) {
      if (f.full && T >= f.emptyAt) {
        f.full = false;
        f.since = T;
      }
    }
    for (const a of this.animals) {
      if (T < a.next || night) continue;
      a.fx = a.x;
      a.fy = a.y;
      const opts = ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as Pt[])
        .map(([dx, dy]): Pt => [a.x + dx, a.y + dy])
        .filter(([X, Y]) => a.ok(X, Y) && !this.animals.some((o) => o !== a && o.x === X && o.y === Y));
      const [X, Y] = opts[Math.floor(this.r() * opts.length)] ?? [a.x, a.y];
      if (X !== a.x) a.flip = X < a.x;
      a.x = X;
      a.y = Y;
      a.t0 = T;
      a.dur = a.kind === "cow" ? 900 : a.kind === "chicken" ? 350 : 600;
      a.next = T + a.dur + this.rr(600, a.kind === "cow" ? 3500 : 2200);
    }

    if (R.mode === "sleep") {
      if (this.tod() < 100_000) {
        R.inside = false;
        R.mode = "think";
        R.until = T + 400;
        R.dir = "down";
      }
    } else if (R.mode === "think") {
      if (T >= R.until) this.decide();
    } else if (R.mode === "walk") {
      if (R.mv && T - R.mv.t0 >= R.mv.dur) {
        R.x = R.mv.to[0];
        R.y = R.mv.to[1];
        R.mv = null;
      }
      if (!R.mv && this.bedtime() && R.goal?.task !== "sleep") {
        // hari mulai gelap: batalkan tugas, pulang
        R.mode = "think";
        R.until = T;
        R.goal = null;
        R.path = [];
      } else if (!R.mv) {
        const n = R.path.shift();
        if (n) {
          R.dir = dirOf(n[0] - R.x, n[1] - R.y);
          R.mv = { from: [R.x, R.y], to: n, t0: T, dur: STEP_MS };
        } else if (R.goal) {
          R.dir = dirOf(R.goal.x - R.x, R.goal.y - R.y);
          R.act = { t0: T, dur: DURATION[R.goal.task] };
          R.mode = "act";
        }
      }
    } else if (R.mode === "act" && R.act && T - R.act.t0 >= R.act.dur) {
      this.applyAct();
    }
  }

  /* ── observasi untuk model ── */

  grid() {
    const out: number[][] = [];
    for (let y = 0; y < ROWS; y++) {
      const row: number[] = [];
      for (let x = 0; x < COLS; x++) {
        const t = LAYOUT[y][x];
        let v: number;
        if (t === "trough") v = this.feederAt(x, y)?.full ? 8 : 7;
        else if (t === "soil") {
          const c = this.cropAt.get(y * COLS + x)!;
          v = !c.type ? 10 + (c.wet ? 1 : 0) : CROP_CODE[c.type] * 10 + c.stage * 2 + (c.wet ? 1 : 0);
        } else v = CODE[t] ?? 0;
        row.push(v);
      }
      out.push(row);
    }
    const hungry: Record<AnimalKind, boolean> = {
      chicken: !this.feeders[0].full,
      cow: !this.feeders[1].full,
      fish: !this.feeders[2].full,
    };
    for (const a of this.animals) out[a.y][a.x] = ANIMAL_CODE[a.kind] + (hungry[a.kind] ? 1 : 0);
    const R = this.robot;
    let under = 14;
    if (!R.inside) {
      under = out[R.y][R.x];
      out[R.y][R.x] = ROBOT_CODE;
    }
    return { grid: out, under };
  }

  private makeSnapshot(): FarmSnapshot {
    const R = this.robot;
    const tod = this.tod();
    const hh = tod < NIGHT_AT ? 5 + (14 * tod) / NIGHT_AT : 19 + (10 * (tod - NIGHT_AT)) / (DAY_MS - NIGHT_AT);
    const time = `${String(Math.floor(hh) % 24).padStart(2, "0")}:${String(Math.floor((hh % 1) * 6) * 10).padStart(2, "0")}`;
    const max = Math.max(1, ...this.top.map((n) => n.score));
    const g = R.goal;

    let title: string;
    let detail = g ? R.why : "";
    if (R.mode === "sleep") {
      title = "Sleeping at home";
      detail = `Wakes up at dawn · ${Math.max(0, Math.ceil((DAY_MS - tod) / 1000))}s of night left`;
    } else if (R.mode === "act" && g) title = this.verb(g);
    else if (R.mode === "walk" && g) title = `Heading to: ${g.label}`;
    else title = R.why === "All done, waiting" ? R.why : "Choosing a job…";

    const { grid, under } = this.grid();
    return {
      ready: true,
      day: this.dayNum(),
      time,
      phase: this.phase(),
      dayPct: (tod / DAY_MS) * 100,
      paused: this.paused,
      fast: this.fast,
      seed: this.seed,
      now: { title, detail, sleeping: R.mode === "sleep" },
      water: R.tank,
      feed: R.feed,
      basket: R.bag,
      counts: { ...this.counts },
      queue: this.top.map((n) => ({ job: n.job, label: n.label, score: n.score, pct: (n.score / max) * 100 })),
      grid,
      under,
      robot: [R.x, R.y],
      dir: R.dir,
      inside: R.inside,
      target: g ? [g.x, g.y] : null,
    };
  }

  private verb(g: Goal) {
    const ref = g.ref;
    const crop = ref && "stage" in ref ? ref : null;
    const feeder = ref && "animal" in ref ? ref : null;
    switch (g.task) {
      case "water":
        return `Watering ${crop?.type ?? "crops"}`;
      case "sow":
        return `Sowing ${crop?.bed ?? "seeds"}`;
      case "harvest":
        return `Harvesting ${crop?.type ?? "crops"}`;
      case "feed":
        return `Feeding the ${feeder ? PLURAL[feeder.animal] : "animals"}`;
      case "fish":
        return "Feeding the fish";
      case "refill":
        return "Refilling water at the well";
      case "deposit":
        return "Dropping off the harvest, grabbing feed";
      case "sleep":
        return "Going inside to sleep";
    }
  }
}

let farm: FarmSim | null = null;
export function getFarm() {
  return (farm ??= new FarmSim());
}
