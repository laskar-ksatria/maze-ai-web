/**
 * Simulasi "AI belajar keluar labirin" dari blueprint, ditulis ulang
 * sebagai store yang bisa di-subscribe React dan memancarkan baris log.
 *
 * Satu run = tiga percobaan, lalu selesai:
 *   1. gerak acak, sering nabrak
 *   2. DFS, memetakan setiap sel
 *   3. BFS di atas sel yang sudah diketahui → rute terpendek
 *
 * Sebelum itu pengunjung meminta labirin acak ke backend (seed), lalu labirin
 * digali bertahap supaya prosesnya terlihat. Alur status:
 *   empty → loading → generating → idle → running → done → (new maze) loading …
 *   loading → error → (try again) loading …
 * Tidak ada yang disimpan, jadi refresh = reset = kembali ke "empty".
 */

import { MAZE_ENDPOINT, REQUEST_TIMEOUT_MS, requestMaze } from "@/lib/maze/api";

export const W = 21;
export const H = 15;
export const START: P = [1, 1];
export const EXIT: P = [19, 13];
const ROOMS = ((W - 1) / 2) * ((H - 1) / 2);

export type P = [number, number];
export type Dir = "down" | "left" | "right" | "up";
export const DIRS: Record<Dir, P> = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] };
const NAMES = Object.keys(DIRS) as Dir[];

export type SimEvent =
  | { type: "title"; attempt: number; dur: number }
  | { type: "move"; from: P; to: P; dir: Dir; dur: number; back?: boolean }
  | { type: "bump"; dir: Dir; at: P; dur: number }
  | { type: "confused"; dur: number; giveUp?: boolean }
  | { type: "remember"; dur: number }
  | { type: "win"; dur: number };

export type SimStatus = "empty" | "loading" | "error" | "generating" | "idle" | "running" | "done";
export type LogKind = "sys" | "move" | "bump" | "think" | "map" | "win" | "cmd" | "out" | "err";
export type LogLine = { id: number; t: number; kind: LogKind; text: string };

export type SimSnapshot = {
  status: SimStatus;
  attempt: number;
  steps: number;
  bumps: number;
  known: number;
};

type AttemptResult = { attempt: number; steps: number; bumps: number; escaped: boolean; known: number };

/** Satu langkah animasi generate: op penggalian + durasinya (ms). */
export type GenStep = (CarveOp | { k: "place" } | { k: "drop" }) & { dur: number };
export type GenState = {
  steps: GenStep[];
  i: number;
  /** waktu di langkah sekarang / total sejak generate dimulai */
  opT: number;
  t: number;
  final: number[][];
  /** jalur DFS yang sedang digali (disorot), kepala = posisi penggali */
  stack: { cell: P; wall?: P }[];
  head: P | null;
  flashes: { cell: P; t: number }[];
  digs: number;
  cuts: number;
};
// gali maju pelan, mundur (backtrack) cepat, jalan pintas berkedip satu-satu
const GEN_DUR = { dig: 18, back: 8, cut: 110, place: 320, drop: 420 } as const;
const solid = () => Array.from({ length: H }, () => Array<number>(W).fill(1));

export const TOTAL_CELLS = W * H;
const MAX_LINES = 400;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Langkah penggalian, direkam supaya proses generate bisa diputar ulang di canvas. */
export type CarveOp = { k: "dig"; cell: P; wall?: P } | { k: "back" } | { k: "cut"; cell: P };

/** DFS carving + beberapa jalan pintas, sama dengan blueprint. `ops` (opsional) merekam tiap langkah. */
export function carveMaze(seed: number, w = W, h = H, shortcuts = 7, ops?: CarveOp[]) {
  const r = rng(seed * 9973 + 1);
  const g = Array.from({ length: h }, () => Array<number>(w).fill(1));
  const st: P[] = [[1, 1]];
  g[1][1] = 0;
  ops?.push({ k: "dig", cell: [1, 1] });
  while (st.length) {
    const [x, y] = st[st.length - 1];
    const n = (
      [
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
      ] as P[]
    )
      .map(([a, b]) => [x + a, y + b, a, b])
      .filter(([X, Y]) => X > 0 && Y > 0 && X < w - 1 && Y < h - 1 && g[Y][X] === 1);
    if (!n.length) {
      st.pop();
      ops?.push({ k: "back" });
      continue;
    }
    const [X, Y, a, b] = n[Math.floor(r() * n.length)];
    g[y + b / 2][x + a / 2] = 0;
    g[Y][X] = 0;
    st.push([X, Y]);
    ops?.push({ k: "dig", cell: [X, Y], wall: [x + a / 2, y + b / 2] });
  }
  for (let k = 0, opened = 0; k < 400 && opened < shortcuts; k++) {
    const x = 1 + Math.floor(r() * (w - 2));
    const y = 1 + Math.floor(r() * (h - 2));
    if (g[y][x] !== 1) continue;
    const horiz = g[y][x - 1] === 0 && g[y][x + 1] === 0 && g[y - 1][x] === 1 && g[y + 1][x] === 1;
    const vert = g[y - 1][x] === 0 && g[y + 1][x] === 0 && g[y][x - 1] === 1 && g[y][x + 1] === 1;
    if (horiz || vert) {
      g[y][x] = 0;
      opened++;
      ops?.push({ k: "cut", cell: [x, y] });
    }
  }
  return { grid: g, r };
}

export function fmtTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const ds = Math.floor((ms % 1000) / 100);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.${ds}`;
}

const key = (p: P) => p[1] * W + p[0];
const nb = (p: P, d: Dir): P => [p[0] + DIRS[d][0], p[1] + DIRS[d][1]];
const isExit = (p: P) => p[0] === EXIT[0] && p[1] === EXIT[1];
const fmtP = (p: P) => `(${p[0]},${p[1]})`;

export class MazeSim {
  seed = 0;
  grid: number[][] = solid();
  gen: GenState | null = null;
  /** alasan gagal terakhir (status "error") */
  error: string | null = null;
  private request: AbortController | null = null;
  ev: SimEvent[] = [];
  ei = 0;
  eT = 0;
  simT = 0;
  runT = 0;
  known = new Set<number>();
  pos: P = [...START];
  trail: P[] = [];
  attempt = 1;
  cnt = { steps: 0, bumps: 0 };
  status: SimStatus = "empty";
  plan = { firstWon: false, shortest: 0 };
  results: AttemptResult[] = [];

  private snap!: SimSnapshot;
  private snapSubs = new Set<() => void>();
  private lines: LogLine[] = [];
  private linesSnap: LogLine[] = [];
  private lineId = 0;
  private logSubs = new Set<() => void>();
  private flushQueued = false;

  constructor() {
    this.toEmpty();
    this.snap = this.makeSnap();
  }

  /* ── store ─────────────────────────────────────────────────────────── */

  subscribe = (fn: () => void) => {
    this.snapSubs.add(fn);
    return () => this.snapSubs.delete(fn);
  };
  getSnapshot = () => this.snap;

  subscribeLog = (fn: () => void) => {
    this.logSubs.add(fn);
    return () => this.logSubs.delete(fn);
  };
  getLines = () => this.linesSnap;

  private makeSnap(): SimSnapshot {
    return {
      status: this.status,
      attempt: this.attempt,
      steps: this.cnt.steps,
      bumps: this.cnt.bumps,
      known: this.known.size,
    };
  }

  private sync() {
    const n = this.makeSnap();
    const o = this.snap;
    if (
      o &&
      o.status === n.status &&
      o.attempt === n.attempt &&
      o.steps === n.steps &&
      o.bumps === n.bumps &&
      o.known === n.known
    )
      return;
    this.snap = n;
    for (const fn of this.snapSubs) fn();
  }

  log(kind: LogKind, text: string) {
    this.lines.push({ id: ++this.lineId, t: this.runT, kind, text });
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
    if (!this.flushQueued) {
      this.flushQueued = true;
      queueMicrotask(() => {
        this.flushQueued = false;
        this.linesSnap = this.lines.slice();
        for (const fn of this.logSubs) fn();
      });
    }
  }

  clearLog() {
    this.lines = [];
    this.log("sys", "log cleared");
  }

  /* ── kontrol: generate, play, reset ────────────────────────────────── */

  /**
   * Minta labirin baru ke backend (dari "empty", "error", atau setelah run selesai),
   * lalu gali. animate=false (reduced motion) langsung jadi tanpa animasi gali.
   */
  async generate(animate = true) {
    if (this.status === "loading" || this.status === "generating" || this.status === "running") return;
    const req = new AbortController();
    this.request = req;
    const timer = setTimeout(() => req.abort(), REQUEST_TIMEOUT_MS);
    this.status = "loading";
    this.error = null;
    this.gen = null;
    this.grid = solid();
    this.ev = [];
    this.clearRun();
    this.runT = 0;
    this.lines = [];
    this.log("cmd", `GET ${MAZE_ENDPOINT}`);
    this.sync();

    const t0 = performance.now();
    try {
      const { seed } = await requestMaze(req.signal);
      if (this.request !== req) return; // di-reset selama menunggu
      this.runT = performance.now() - t0;
      this.log("out", `200 OK · maze received in ${(this.runT / 1000).toFixed(2)}s`);
      this.carve(seed, animate);
    } catch (err) {
      if (this.request !== req) return;
      this.runT = performance.now() - t0;
      const why = req.signal.aborted
        ? "timed out"
        : err instanceof TypeError
          ? "network error"
          : err instanceof Error
            ? err.message
            : "unknown error";
      this.status = "error";
      this.error = why;
      this.log("err", `request failed · ${why}`);
      this.log("sys", "press try again, or reset");
    } finally {
      clearTimeout(timer);
      if (this.request === req) this.request = null;
    }
    this.sync();
  }

  /** Gali labirin dari seed. Rute ketiga percobaan dihitung di atas labirin final; yang dianimasikan hanya penggaliannya. */
  private carve(seed: number, animate: boolean) {
    this.seed = seed;
    const ops: CarveOp[] = [];
    const { grid, r } = carveMaze(this.seed, W, H, 7, ops);
    grid[START[1]][START[0]] = 2;
    grid[EXIT[1]][EXIT[0]] = 3;
    this.grid = grid;
    this.buildEvents(r);

    this.grid = solid();
    this.clearRun();
    this.status = "generating";
    this.log("sys", `── new maze · ${W}×${H} · depth-first carving ──`);
    const steps: GenStep[] = ops.map((o) => ({ ...o, dur: GEN_DUR[o.k] }));
    steps.push({ k: "place", dur: GEN_DUR.place }, { k: "drop", dur: GEN_DUR.drop });
    this.gen = { steps, i: 0, opT: 0, t: 0, final: grid, stack: [], head: null, flashes: [], digs: 0, cuts: 0 };
    this.applyGen(steps[0]);
    if (!animate) {
      for (let i = 1; i < steps.length; i++) this.applyGen(steps[i]);
      this.finishGen();
    }
  }

  /** Mulai run di labirin yang sudah jadi. */
  play() {
    if (this.status !== "idle") return;
    this.status = "running";
    this.runT = 0;
    this.log("sys", "run started · 3 attempts");
    this.startEv();
    this.sync();
  }

  /** Kembali ke kondisi awal tanpa labirin, sama seperti refresh halaman. */
  reset() {
    this.request?.abort();
    this.request = null;
    this.toEmpty();
    this.sync();
  }

  private toEmpty() {
    this.status = "empty";
    this.error = null;
    this.gen = null;
    this.grid = solid();
    this.ev = [];
    this.clearRun();
    this.runT = 0;
    this.lines = [];
    this.log("sys", "maze-ai v1.0 · local simulation");
    this.log("sys", "no maze yet · every visit gets a new one");
    this.log("sys", "press generate maze to begin");
  }

  private clearRun() {
    this.ei = 0;
    this.eT = 0;
    this.known = new Set();
    this.pos = [...START];
    this.trail = [];
    this.attempt = 1;
    this.cnt = { steps: 0, bumps: 0 };
    this.results = [];
  }

  /* ── generate ──────────────────────────────────────────────────────── */

  genStep(): GenStep | null {
    return this.gen?.steps[this.gen.i] ?? null;
  }

  private applyGen(s: GenStep) {
    const g = this.gen!;
    switch (s.k) {
      case "dig": {
        if (s.wall) this.grid[s.wall[1]][s.wall[0]] = 0;
        this.grid[s.cell[1]][s.cell[0]] = 0;
        g.stack.push({ cell: s.cell, wall: s.wall });
        g.head = s.cell;
        g.digs++;
        // log tiap kuartal kemajuan
        if (Math.floor((g.digs * 4) / ROOMS) > Math.floor(((g.digs - 1) * 4) / ROOMS)) {
          this.log("map", `carved ${g.digs}/${ROOMS} rooms`);
        }
        break;
      }
      case "back":
        g.stack.pop();
        g.head = g.stack.at(-1)?.cell ?? null;
        break;
      case "cut":
        this.grid[s.cell[1]][s.cell[0]] = 0;
        g.flashes.push({ cell: s.cell, t: g.t });
        g.cuts++;
        break;
      case "place":
        this.log(
          "map",
          g.cuts ? `opened ${g.cuts} shortcuts · more than one way through` : "no shortcuts · a perfect maze",
        );
        this.grid[START[1]][START[0]] = 2;
        this.grid[EXIT[1]][EXIT[0]] = 3;
        g.stack = [];
        g.head = null;
        this.log("sys", `start ${fmtP(START)} · exit ${fmtP(EXIT)}`);
        break;
      case "drop":
        break;
    }
  }

  private stepGen(dt: number) {
    const g = this.gen;
    if (!g) return;
    g.t += dt;
    g.opT += dt;
    this.runT += dt;
    while (g.opT >= g.steps[g.i].dur) {
      g.opT -= g.steps[g.i].dur;
      g.i++;
      if (g.i >= g.steps.length) {
        this.finishGen();
        return;
      }
      this.applyGen(g.steps[g.i]);
    }
  }

  private finishGen() {
    if (!this.gen) return;
    this.grid = this.gen.final;
    this.gen = null;
    this.clearRun();
    this.trail = [[...START]];
    this.know(...START);
    this.status = "idle";
    this.log("sys", "maze ready · press play");
  }

  /* ── dunia ─────────────────────────────────────────────────────────── */

  open(x: number, y: number) {
    return y >= 0 && y < H && x >= 0 && x < W && this.grid[y][x] !== 1;
  }

  private buildEvents(r: () => number) {
    const ev: SimEvent[] = [];
    const visited = new Set([key(START)]);
    ev.push({ type: "title", attempt: 1, dur: 900 });
    let p: P = [...START];
    let last: Dir | null = null;
    let won = false;
    for (let i = 0; i < 46 && !won; i++) {
      const openD = NAMES.filter((dd) => this.open(...nb(p, dd)));
      const d: Dir =
        last && r() < 0.5
          ? last
          : r() < 0.65
            ? openD[Math.floor(r() * openD.length)]
            : NAMES[Math.floor(r() * 4)];
      const n = nb(p, d);
      if (!this.open(...n)) {
        ev.push({ type: "bump", dir: d, at: n, dur: 360 });
        if (r() < 0.35) ev.push({ type: "confused", dur: 1200 });
        last = null;
      } else {
        ev.push({ type: "move", from: p, to: n, dir: d, dur: 300 });
        p = n;
        last = d;
        visited.add(key(p));
        if (isExit(p)) {
          won = true;
          ev.push({ type: "win", dur: 1200 });
        }
      }
    }
    if (!won) ev.push({ type: "confused", dur: 1800, giveUp: true });
    this.plan.firstWon = won;

    ev.push({ type: "title", attempt: 2, dur: 900 }, { type: "remember", dur: 1200 });
    const seen = new Set([key(START)]);
    const stack: P[] = [[...START]];
    while (stack.length) {
      const cur = stack[stack.length - 1];
      if (isExit(cur)) break;
      const opts = NAMES.filter((d) => {
        const n = nb(cur, d);
        return this.open(...n) && !seen.has(key(n));
      });
      if (opts.length) {
        const d = opts[Math.floor(r() * opts.length)];
        const n = nb(cur, d);
        seen.add(key(n));
        visited.add(key(n));
        stack.push(n);
        ev.push({ type: "move", from: cur, to: n, dir: d, dur: 220 });
      } else {
        stack.pop();
        const b = stack[stack.length - 1];
        if (!b) break;
        const d = NAMES.find((dd) => b[0] - cur[0] === DIRS[dd][0] && b[1] - cur[1] === DIRS[dd][1])!;
        ev.push({ type: "move", from: cur, to: b, dir: d, dur: 220, back: true });
      }
    }

    ev.push({ type: "win", dur: 1200 }, { type: "title", attempt: 3, dur: 900 }, { type: "remember", dur: 1200 });
    const prev = new Map<number, [P, Dir] | null>([[key(START), null]]);
    const q: P[] = [[...START]];
    while (q.length) {
      const c = q.shift()!;
      if (isExit(c)) break;
      for (const d of NAMES) {
        const n = nb(c, d);
        const k = key(n);
        if (visited.has(k) && this.open(...n) && !prev.has(k)) {
          prev.set(k, [c, d]);
          q.push(n);
        }
      }
    }
    const path: { from: P; to: P; d: Dir }[] = [];
    let k = key(EXIT);
    while (prev.get(k)) {
      const [c, d] = prev.get(k)!;
      path.unshift({ from: c, to: [k % W, Math.floor(k / W)], d });
      k = key(c);
    }
    this.plan.shortest = path.length;
    for (const s of path) ev.push({ type: "move", from: s.from, to: s.to, dir: s.d, dur: 300 });
    ev.push({ type: "win", dur: 1600 });
    this.ev = ev;
  }

  private know(x: number, y: number) {
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const X = x + a;
      const Y = y + b;
      if (X >= 0 && Y >= 0 && X < W && Y < H) this.known.add(Y * W + X);
    }
  }

  private pct() {
    return Math.round((this.known.size / TOTAL_CELLS) * 100);
  }

  private record(escaped: boolean) {
    this.results.push({ attempt: this.attempt, ...this.cnt, escaped, known: this.known.size });
  }

  private startEv() {
    const e = this.ev[this.ei];
    if (!e) return;
    switch (e.type) {
      case "title": {
        this.pos = [...START];
        this.trail = [[...START]];
        this.attempt = e.attempt;
        this.cnt = { steps: 0, bumps: 0 };
        this.know(...START);
        const mode =
          e.attempt === 1
            ? "random mode · no map yet"
            : e.attempt === 2
              ? "DFS explore · record every cell"
              : `BFS shortest route · ${this.plan.shortest} steps`;
        this.log("sys", `── attempt ${e.attempt} · ${mode} ──`);
        break;
      }
      case "bump":
        this.cnt.bumps++;
        this.known.add(e.at[1] * W + e.at[0]);
        this.log("bump", `wall at ${fmtP(e.at)} · heading ${e.dir} · total ${this.cnt.bumps}`);
        break;
      case "confused":
        if (e.giveUp) this.record(false);
        this.log(
          "think",
          e.giveUp ? `giving up after ${this.cnt.steps} steps · exit not found` : "confused… ( ? )",
        );
        break;
      case "remember":
        this.log("map", `loading map: ${this.known.size} cells known (${this.pct()}%)`);
        break;
      case "win":
        this.record(true);
        this.log(
          "win",
          `escaped at ${fmtP(EXIT)} · ${this.cnt.steps} steps · ${this.cnt.bumps} bumps · map ${this.pct()}%`,
        );
        break;
    }
  }

  private endEv(e: SimEvent) {
    if (e.type !== "move") return;
    this.pos = e.to;
    this.trail.push(e.to);
    this.know(...e.to);
    this.cnt.steps++;
    const label = e.back ? "back" : e.dir;
    this.log("move", `${label.padEnd(5, " ")} ${fmtP(e.from)} -> ${fmtP(e.to)}`);
  }

  private finish() {
    this.status = "done";
    this.log("sys", "── run complete ──");
    for (const r of this.results) {
      const how = r.escaped ? "escaped" : "gave up";
      this.log("out", `attempt ${r.attempt}: ${r.steps} steps · ${r.bumps} bumps · ${how}`);
    }
    const first = this.results[0];
    const last = this.results.at(-1);
    if (first && last && first !== last) {
      this.log(
        "win",
        `learned: ${first.escaped ? "escaped" : "lost"} with ${first.bumps} bumps -> shortest route, ${last.steps} steps, ${last.bumps} bumps`,
      );
    }
    this.log("sys", "press new maze to try another one, or reset");
  }

  step(dt: number) {
    if (this.status === "generating") {
      this.stepGen(dt);
      this.sync();
      return;
    }
    if (this.status !== "running") return;
    this.simT += dt;
    this.runT += dt;
    this.eT += dt;
    while (this.ev[this.ei] && this.eT >= this.ev[this.ei].dur) {
      this.eT -= this.ev[this.ei].dur;
      this.endEv(this.ev[this.ei]);
      this.ei++;
      if (this.ei >= this.ev.length) {
        this.finish();
        break;
      }
      this.startEv();
    }
    this.sync();
  }

  current(): SimEvent | { type: "idle"; dur: number } {
    return this.ev[this.ei] ?? { type: "idle", dur: 1 };
  }
}

let instance: MazeSim | null = null;

export function getSim() {
  instance ??= new MazeSim();
  return instance;
}

export const SERVER_SNAPSHOT: SimSnapshot = {
  status: "empty",
  attempt: 1,
  steps: 0,
  bumps: 0,
  known: 0,
};
export const EMPTY_LINES: LogLine[] = [];
