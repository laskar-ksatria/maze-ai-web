/**
 * Store game Maze AI: membuat map di backend, membuka stream SSE, lalu memutar
 * event yang masuk sebagai animasi dengan kecepatan tetap. Bisa di-subscribe React
 * (useSyncExternalStore) dan memancarkan baris log untuk terminal.
 *
 * Alur status:
 *   empty → loading (POST /api/games) → generating (animasi gali) → idle
 *   idle → starting (stream terhubung, POST start) → running → done
 *   running → stopping (POST stop) → done
 *   idle → expired (tidak di-start dalam 2 menit)
 *   loading → error → (try again) loading …
 *
 * Backend mengirim event secepat mungkin, kadang berombongan (satu `move` bisa
 * berisi sampai 40 `step`). Semua event game masuk ke satu antrean berurutan:
 * `step` 300 ms, `bump` 380 ms, sisanya (log, pose, `end`) 0 ms, jadi log dan
 * layar hasil selalu sinkron dengan posisi robot di layar.
 *
 * Game yang sedang berjalan dicatat di localStorage; setelah reload, stream
 * dibuka lagi dan robot melanjutkan dari keadaan terakhir.
 */

import { toast } from "sonner";
import {
  ApiError,
  GAME_EVENTS,
  createGame,
  describeError,
  getHealth,
  isApiError,
  isDifficulty,
  isSnapshot,
  isWalk,
  listGames,
  startGame,
  stopGame,
  streamUrl,
  type Cell,
  type Dir,
  type Difficulty,
  type EndReason,
  type GameEventName,
  type GameEvents,
  type Snapshot,
  type Stats,
  type Walk,
} from "@/lib/maze/api";
import { hashSeed, replayCarve, type CarveOp, type P } from "@/lib/maze/carve";

export type { P } from "@/lib/maze/carve";
export type { Dir, Difficulty, Walk } from "@/lib/maze/api";

export const DEFAULT_W = 21;
export const DEFAULT_H = 15;
/** Kecepatan putar dari backend: 300 ms per sel, 380 ms per tabrakan. */
export const STEP_MS = 300;
export const BUMP_MS = 380;
const CONNECT_TIMEOUT_MS = 10_000;
/** Lebih pendek dari batas 60 dtk backend tanpa penonton, supaya masih sempat menyambung ulang. */
const STALL_MS = 20_000;
const RETRY_MS = [1_000, 2_000, 4_000, 8_000];
const STOP_FALLBACK_MS = 8_000;
/** Backend meng-expire game `ready` yang tidak di-start dalam 2 menit. */
const READY_TTL_MS = 120_000;
const ACTIVE_KEY = "maze_active_game";
const DIFFICULTY_KEY = "maze_difficulty";
const WALK_KEY = "maze_walk";
const MAX_LINES = 400;

export const DIRS: Record<Dir, P> = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] };

export type Status =
  | "empty"
  | "loading"
  | "error"
  | "generating"
  | "idle"
  | "starting"
  | "running"
  | "stopping"
  | "done"
  | "expired";
export type Link = "off" | "connecting" | "live" | "reconnecting";
/** Pose robot saat antrean animasi kosong. */
export type Pose = "idle" | "think" | "confused" | "win";
export type Server = "unknown" | "up" | "mock" | "llm_down" | "unreachable";
export type LogKind = "sys" | "move" | "bump" | "think" | "guard" | "map" | "win" | "cmd" | "out" | "err";
export type LogLine = { id: number; t: number; kind: LogKind; text: string };
export type Problem = { title: string; message: string };
export type Result = { reason: Exclude<EndReason, "expired">; stats: Stats; durationMs: number; shortest: number };

export type GameSnapshot = {
  status: Status;
  w: number;
  h: number;
  /** grid sudah boleh digambar (bukan sedang dimuat/digali) */
  hasMap: boolean;
  steps: number;
  wallHits: number;
  calls: number;
  round: number;
  knownPath: number;
  totalPath: number;
  /** posisi di antrean model (event `queued`), null bila tidak menunggu */
  waiting: number | null;
  /** pilihan pengunjung; null = default server (MAZE_DIFFICULTY) */
  choice: Difficulty | null;
  /** difficulty, junction, dan dead end map sekarang (null bila belum ada map atau backend lama) */
  difficulty: Difficulty | null;
  junctions: number | null;
  deadEnds: number | null;
  /** mode jalan pilihan pengunjung, dipakai saat Play */
  walkChoice: Walk;
  /** mode jalan game yang sudah di-start (null bila belum di-start) */
  walk: Walk | null;
  link: Link;
  server: Server;
};

export type Anim =
  | { k: "step"; to: P; revealed: [number, number, Cell][]; dur: number }
  /** hit: tabrakan sudah dihitung (saat animasinya mulai) */
  | { k: "bump"; at: P; dir: Dir; dur: number; hit?: boolean }
  | { k: "do"; run: () => void; dur: 0 };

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
  rooms: number;
  cuts: number;
};
// gali maju pelan, mundur (backtrack) cepat, jalan pintas berkedip satu-satu
const GEN_DUR = { dig: 18, back: 8, cut: 110, place: 320, drop: 420 } as const;

const BUSY: ReadonlySet<Status> = new Set(["loading", "generating", "starting", "running", "stopping"]);
const PLAYING: ReadonlySet<Status> = new Set(["starting", "running", "stopping"]);
export const isBusyStatus = (s: Status) => BUSY.has(s);
export const isPlayingStatus = (s: Status) => PLAYING.has(s);

const ROUND_WHY: Record<GameEvents["round"]["reason"], string> = {
  steps: "16 turns used, fresh start",
  no_tool_call: "the model didn't pick a direction",
  guard: "two wasted moves in a row",
};

const solid = (w: number, h: number) => Array.from({ length: h }, () => Array<number>(w).fill(1));
const fog = (w: number, h: number) => Array.from({ length: h }, () => Array<Cell>(w).fill(-1));
const fmtP = ([x, y]: P) => `(${x},${y})`;
const short = (id: string) => `${id.slice(0, 8)}…`;

export function fmtTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const ds = Math.floor((ms % 1000) / 100);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.${ds}`;
}

function readKey(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeKey(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}
function parse(e: Event): unknown {
  try {
    return JSON.parse((e as MessageEvent<string>).data);
  } catch {
    return null;
  }
}

export class MazeGame {
  /* map */
  id: string | null = null;
  w = DEFAULT_W;
  h = DEFAULT_H;
  /** dunia nyata: 0 jalan, 1 dinding, 3 exit */
  grid: number[][] = solid(DEFAULT_W, DEFAULT_H);
  /** catatan robot: -1 kabut, 0 jalan, 1 dinding */
  memory: Cell[][] = fog(DEFAULT_W, DEFAULT_H);
  start: P = [1, 1];
  exit: P = [1, 1];
  shortest = 0;
  totalPath = 0;
  knownPath = 0;
  difficulty: Difficulty | null = null;
  junctions: number | null = null;
  deadEnds: number | null = null;
  /** difficulty pilihan pengunjung (disimpan di localStorage); null = default server */
  choice: Difficulty | null = null;
  /** mode jalan pilihan pengunjung (disimpan di localStorage) */
  walkChoice: Walk = "corridor";
  walk: Walk | null = null;
  gen: GenState | null = null;

  /* run */
  pos: P = [1, 1];
  /** sel yang pernah diinjak (key = y * w + x) */
  trail = new Set<number>();
  round = 1;
  steps = 0;
  wallHits = 0;
  calls = 0;
  waiting: number | null = null;
  pose: Pose = "idle";
  poseT = 0;
  queue: Anim[] = [];
  /** waktu berjalan di item terdepan antrean */
  eT = 0;
  clock = 0;
  result: Result | null = null;
  status: Status = "empty";
  problem: Problem | null = null;
  link: Link = "off";
  server: Server = "unknown";

  private request: AbortController | null = null;
  private es: EventSource | null = null;
  private lastId = 0;
  /** snapshot pertama game ini sudah diterima (snapshot saat sambung ulang diabaikan) */
  private hasSnapshot = false;
  /** koneksi stream yang sekarang sudah menerima snapshot-nya */
  private connOpen = false;
  private resuming: "silent" | "loud" | null = null;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private stallTimer: ReturnType<typeof setTimeout> | undefined;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  private stopAsked = false;
  /** event `end` sudah diterima (mungkin masih menunggu giliran di antrean) */
  private ended = false;
  private startedAt = 0;
  private mapMark = 0;
  private waiters: { ok: () => void; fail: (err: unknown) => void }[] = [];
  private restored = false;
  private healthChecked = false;
  private t0 = 0;

  private snap!: GameSnapshot;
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
  getResult = () => this.result;
  getProblem = () => this.problem;

  subscribeLog = (fn: () => void) => {
    this.logSubs.add(fn);
    return () => this.logSubs.delete(fn);
  };
  getLines = () => this.linesSnap;

  private makeSnap(): GameSnapshot {
    return {
      status: this.status,
      w: this.w,
      h: this.h,
      hasMap: this.hasMap(),
      steps: this.steps,
      wallHits: this.wallHits,
      calls: this.calls,
      round: this.round,
      knownPath: this.knownPath,
      totalPath: this.totalPath,
      waiting: this.waiting,
      choice: this.choice,
      difficulty: this.difficulty,
      junctions: this.junctions,
      deadEnds: this.deadEnds,
      walkChoice: this.walkChoice,
      walk: this.walk,
      link: this.link,
      server: this.server,
    };
  }

  private sync() {
    const n = this.makeSnap();
    const o = this.snap;
    if (o && (Object.keys(n) as (keyof GameSnapshot)[]).every((k) => o[k] === n[k])) return;
    this.snap = n;
    for (const fn of this.snapSubs) fn();
  }

  log(kind: LogKind, text: string) {
    const t = typeof performance === "undefined" ? 0 : Math.max(0, performance.now() - this.t0);
    this.lines.push({ id: ++this.lineId, t, kind, text });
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

  private startLog() {
    this.lines = [];
    this.t0 = typeof performance === "undefined" ? 0 : performance.now();
  }

  /** Grid boleh digambar: ada map, dan tidak sedang dimuat atau digali. */
  hasMap() {
    return this.totalPath > 0 && this.status !== "loading" && this.status !== "generating";
  }

  /** Item antrean yang sedang dianimasikan (step/bump), null bila robot diam. */
  anim(): Exclude<Anim, { k: "do" }> | null {
    const a = this.queue[0];
    return PLAYING.has(this.status) && a && a.k !== "do" ? a : null;
  }

  /* ── kontrol: generate, play, stop, reset ──────────────────────────── */

  /** Minta map baru ke backend, lalu gali. animate=false (reduced motion) langsung jadi. */
  async generate(animate = true) {
    if (BUSY.has(this.status)) return;
    const req = new AbortController();
    this.request?.abort();
    this.request = req;
    this.clearGame();
    this.status = "loading";
    this.startLog();
    this.log("cmd", "POST /api/games");
    this.sync();

    try {
      const snap = await createGame(this.choice, req.signal);
      if (this.request !== req) return;
      const shape = [
        snap.difficulty,
        snap.junctions !== undefined && `${snap.junctions} junctions`,
        snap.dead_ends !== undefined && `${snap.dead_ends} dead ends`,
      ].filter(Boolean);
      this.log(
        "out",
        `201 Created · ${snap.width}×${snap.height} ${snap.level} maze${shape.length ? ` · ${shape.join(" · ")}` : ""} · exit ${snap.shortest_path} steps away`,
      );
      this.loadMap(snap);
      this.carve(snap, animate);
      // event `end` (expired) datang lewat stream; timer ini jaring pengaman kalau stream sedang putus
      const id = snap.game_id;
      this.expiryTimer = setTimeout(() => {
        if (this.id !== id || (this.status !== "idle" && this.status !== "generating")) return;
        this.expire();
        this.sync();
      }, READY_TTL_MS);
      // buka stream sebelum start, supaya tidak ada event yang terlewat
      this.openStream(snap.game_id);
      if (this.server === "unreachable" || this.server === "llm_down") {
        // server ternyata hidup: perbarui banner dan judul terminal
        this.healthChecked = false;
        void this.checkHealth();
      }
    } catch (err) {
      if (this.request !== req) return;
      if (isApiError(err, "too_many_active_games")) {
        // biasanya game session ini masih berjalan (mis. tab lain atau setelah reload): lanjutkan saja
        const id = await this.findActive();
        if (this.request !== req) return;
        if (id) {
          this.request = null;
          toast.info("You already have a run going. Picking it back up.");
          this.resume(id, "loud");
          return;
        }
      }
      if (isApiError(err, "llm_unavailable")) this.server = "llm_down";
      if (isApiError(err, "invalid_difficulty")) {
        // server tidak mengenal pilihan ini: kembali ke default server untuk percobaan berikutnya
        this.choice = null;
        writeKey(DIFFICULTY_KEY, null);
      }
      this.fail("No maze this time", err);
    } finally {
      if (this.request === req) this.request = null;
    }
    this.sync();
  }

  /** Mulai game `ready`: tunggu stream terhubung dulu, baru POST start. */
  async play() {
    const id = this.id;
    if (this.status !== "idle" || !id) return;
    this.status = "starting";
    this.setPose("idle");
    this.sync();
    try {
      if (!this.es) this.openStream(id, this.hasSnapshot ? this.lastId : undefined);
      await this.untilConnected();
      if (this.id !== id || this.status !== "starting") return;
      const walk = this.walkChoice;
      this.log("cmd", `POST /api/games/${short(id)}/${walk === "cell" ? "start-step" : "start"}`);
      await startGame(id, walk);
      if (this.id !== id) return;
      this.walk ??= walk; // event `start` bisa datang lebih dulu dan sudah mengisinya
      this.log("out", "202 Accepted · queued for the model");
      if (walk === "cell") this.log("sys", "step by step · the model picks every single cell");
      writeKey(ACTIVE_KEY, id);
      this.startedAt = performance.now();
      if (this.status === "starting") this.status = "running";
    } catch (err) {
      if (this.id !== id || this.status !== "starting") return;
      if (isApiError(err, "invalid_state")) {
        // biasanya map sudah expired (lebih dari 2 menit tidak di-start)
        this.expire();
      } else {
        if (isApiError(err, "stream")) this.dropStream();
        if (isApiError(err, "llm_unavailable")) this.server = "llm_down";
        this.status = "idle";
        // backend lama belum punya /start-step
        const message =
          this.walkChoice === "cell" && isApiError(err, "not_found")
            ? "Step-by-step mode isn't available on this server yet."
            : describeError(err);
        this.log("err", `start failed · ${message}`);
        toast.error(message);
      }
    }
    this.sync();
  }

  /** Hentikan game yang berjalan. Hasilnya datang lewat event `end` (reason "stopped"). */
  async stop() {
    const id = this.id;
    if (!id || this.status !== "running") return;
    this.status = "stopping";
    this.stopAsked = true;
    if (this.ended) {
      // server sudah selesai, tinggal sisa animasi: lompati saja
      this.flush();
      this.sync();
      return;
    }
    this.log("cmd", `POST /api/games/${short(id)}/stop`);
    this.sync();
    try {
      await stopGame(id);
      if (this.id !== id || this.status !== "stopping") return;
      this.log("out", "202 Accepted · stopping");
      // `end` biasanya menyusul dalam hitungan milidetik; kalau stream sedang putus, selesaikan sendiri
      clearTimeout(this.stopTimer);
      this.stopTimer = setTimeout(() => {
        if (this.id !== id || this.status !== "stopping") return;
        this.dropStream();
        writeKey(ACTIVE_KEY, null);
        this.flush();
        this.finish({ reason: "stopped", stats: this.localStats(), duration_ms: this.elapsed() });
        this.sync();
      }, STOP_FALLBACK_MS);
    } catch (err) {
      if (this.id !== id || this.status !== "stopping") return;
      if (isApiError(err, "invalid_state")) return; // sudah selesai di server; `end` menyusul lewat stream
      this.stopAsked = false;
      this.status = "running";
      this.log("err", `stop failed · ${describeError(err)}`);
      toast.error(describeError(err));
    }
    this.sync();
  }

  /** Kembali ke kondisi awal tanpa labirin. Saat game berjalan, sama dengan Stop. */
  reset() {
    if (this.status === "running") {
      void this.stop();
      return;
    }
    if (this.status === "starting" || this.status === "stopping") return;
    this.request?.abort();
    this.request = null;
    this.toEmpty();
    this.sync();
  }

  /**
   * Pilih difficulty. Kalau ada map yang belum/sudah dimainkan dengan difficulty lain,
   * langsung buat map baru (backend otomatis meng-expire map `ready` yang lama).
   */
  setDifficulty(d: Difficulty, animate = true) {
    if (BUSY.has(this.status) || !isDifficulty(d)) return;
    this.choice = d;
    writeKey(DIFFICULTY_KEY, d);
    const hasMaze = this.status === "idle" || this.status === "done" || this.status === "expired";
    if (hasMaze && this.difficulty !== d) void this.generate(animate);
    else this.sync();
  }

  /**
   * Pilih mode jalan untuk Play berikutnya. Tidak perlu map baru: mode baru dipakai
   * saat game di-start (`/start` atau `/start-step`).
   */
  setWalk(w: Walk) {
    if (BUSY.has(this.status) || !isWalk(w)) return;
    this.walkChoice = w;
    writeKey(WALK_KEY, w);
    this.sync();
  }

  /** Sekali per halaman: pilihan tersimpan, dan lanjutkan game yang masih berjalan sebelum reload. */
  restore() {
    if (this.restored) return;
    this.restored = true;
    const saved = readKey(DIFFICULTY_KEY);
    if (isDifficulty(saved)) this.choice = saved;
    const walk = readKey(WALK_KEY);
    if (isWalk(walk)) this.walkChoice = walk;
    this.sync();
    const id = readKey(ACTIVE_KEY);
    if (!id || this.status !== "empty") return;
    this.resume(id, "silent");
  }

  /** Sekali per halaman: status backend untuk banner dan judul terminal. */
  async checkHealth() {
    if (this.healthChecked) return;
    this.healthChecked = true;
    const h = await getHealth();
    this.server = !h ? "unreachable" : h.llm === "down" ? "llm_down" : h.mode === "mock" ? "mock" : "up";
    this.sync();
  }

  private toEmpty() {
    this.clearGame();
    this.status = "empty";
    this.startLog();
    this.log("sys", "maze-ai v1.0 · a small language model steers the robot");
    this.log("sys", "no maze yet · every visit gets a new one");
    this.log("sys", "press generate maze to begin");
  }

  private clearGame() {
    this.dropStream();
    this.settleWaiters(new ApiError(0, "stream", "game cleared"));
    clearTimeout(this.stopTimer);
    clearTimeout(this.expiryTimer);
    this.id = null;
    this.w = DEFAULT_W;
    this.h = DEFAULT_H;
    this.grid = solid(DEFAULT_W, DEFAULT_H);
    this.memory = fog(DEFAULT_W, DEFAULT_H);
    this.start = [1, 1];
    this.exit = [1, 1];
    this.shortest = 0;
    this.totalPath = 0;
    this.knownPath = 0;
    this.difficulty = null;
    this.junctions = null;
    this.deadEnds = null;
    this.walk = null;
    this.mapMark = 0;
    this.gen = null;
    this.pos = [1, 1];
    this.trail = new Set();
    this.round = 1;
    this.steps = 0;
    this.wallHits = 0;
    this.calls = 0;
    this.waiting = null;
    this.pose = "idle";
    this.poseT = 0;
    this.queue = [];
    this.eT = 0;
    this.result = null;
    this.problem = null;
    this.lastId = 0;
    this.hasSnapshot = false;
    this.resuming = null;
    this.retries = 0;
    this.stopAsked = false;
    this.ended = false;
    this.startedAt = 0;
  }

  private fail(title: string, err: unknown) {
    this.dropStream();
    this.status = "error";
    this.problem = { title, message: describeError(err) };
    const tag = err instanceof ApiError ? `${err.status || "net"} ${err.code}` : "request failed";
    this.log("err", `${tag} · ${this.problem.message}`);
    this.log("sys", "press try again, or reset");
  }

  private expire() {
    this.dropStream();
    if (this.gen) {
      this.grid = this.gen.final;
      this.gen = null;
    }
    this.queue = [];
    this.eT = 0;
    this.status = "expired";
    this.setPose("idle");
    writeKey(ACTIVE_KEY, null);
    this.log("sys", "maze expired · an unplayed maze lasts 2 minutes");
    this.log("sys", "press new maze to get a fresh one");
  }

  private resume(id: string, mode: "silent" | "loud") {
    this.clearGame();
    this.id = id;
    this.resuming = mode;
    this.status = "loading";
    this.startLog();
    this.log("cmd", `GET /api/games/${short(id)}/stream`);
    this.openStream(id);
    this.sync();
  }

  private async findActive() {
    try {
      const { games } = await listGames(5);
      return games.find((g) => g.status === "queued" || g.status === "running")?.game_id ?? null;
    } catch {
      return null;
    }
  }

  /* ── map ───────────────────────────────────────────────────────────── */

  private loadMap(s: Snapshot) {
    this.id = s.game_id;
    this.w = s.width;
    this.h = s.height;
    this.start = [s.start.x, s.start.y];
    this.exit = [s.exit.x, s.exit.y];
    this.shortest = s.shortest_path;
    this.difficulty = isDifficulty(s.difficulty) ? s.difficulty : null;
    this.junctions = Number.isFinite(s.junctions) ? s.junctions! : null;
    this.deadEnds = Number.isFinite(s.dead_ends) ? s.dead_ends! : null;
    // game `ready` selalu melaporkan "corridor"; mode baru pasti setelah di-start
    this.walk = s.status !== "ready" && isWalk(s.walk) ? s.walk : null;
    this.grid = s.grid.map((r) => r.map((v) => (v === 1 ? 1 : 0)));
    if (this.grid[this.exit[1]]?.[this.exit[0]] !== undefined) this.grid[this.exit[1]][this.exit[0]] = 3;
    this.memory = s.memory.map((r) => r.map((v): Cell => (v === 0 || v === 1 ? v : -1)));
    this.totalPath = s.grid.reduce((n, r) => n + r.filter((v) => v === 0).length, 0);
    this.knownPath = this.memory.reduce((n, r) => n + r.filter((v) => v === 0).length, 0);
    this.mapMark = Math.floor((this.knownPath / Math.max(1, this.totalPath)) * 4);
    this.pos = [s.pos.x, s.pos.y];
    this.trail = new Set([this.key(this.pos)]);
    this.steps = s.stats.steps;
    this.wallHits = s.stats.wall_hits;
    this.calls = s.stats.model_calls;
    this.round = Math.max(1, s.stats.rounds);
    this.queue = [];
    this.eT = 0;
  }

  private key([x, y]: P) {
    return y * this.w + x;
  }

  /** Animasi gali di atas grid backend. Robot "mendarat" di start di akhir. */
  private carve(s: Snapshot, animate: boolean) {
    const final = this.grid;
    const ops = replayCarve(s.grid, this.start, hashSeed(s.game_id));
    const steps: GenStep[] = ops.map((o) => ({ ...o, dur: GEN_DUR[o.k] }));
    steps.push({ k: "place", dur: GEN_DUR.place }, { k: "drop", dur: GEN_DUR.drop });
    const rooms = ops.filter((o) => o.k === "dig").length;
    this.grid = solid(this.w, this.h);
    this.status = "generating";
    this.log("sys", `── new ${this.difficulty ? `${this.difficulty} ` : ""}maze · ${this.w}×${this.h} ──`);
    this.gen = { steps, i: 0, opT: 0, t: 0, final, stack: [], head: null, flashes: [], digs: 0, rooms, cuts: 0 };
    this.applyGen(steps[0]);
    if (!animate) {
      for (let i = 1; i < steps.length; i++) this.applyGen(steps[i]);
      this.finishGen();
    }
  }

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
        if (Math.floor((g.digs * 4) / g.rooms) > Math.floor(((g.digs - 1) * 4) / g.rooms)) {
          this.log("map", `carved ${g.digs}/${g.rooms} rooms`);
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
        this.log("map", g.cuts ? `opened ${g.cuts} shortcuts` : "a perfect maze · exactly one way to every cell");
        this.grid[this.exit[1]][this.exit[0]] = 3;
        g.stack = [];
        g.head = null;
        this.log("sys", `start ${fmtP(this.start)} · exit hidden somewhere in the fog`);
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
    if (this.status !== "generating") return;
    this.status = "idle";
    this.setPose("idle");
    this.log("sys", "maze ready · press play");
  }

  /* ── stream SSE ────────────────────────────────────────────────────── */

  private openStream(id: string, from?: number) {
    this.dropStream();
    const es = new EventSource(streamUrl(id, from));
    this.es = es;
    this.link = this.hasSnapshot ? "reconnecting" : "connecting";
    this.armStall(id, CONNECT_TIMEOUT_MS);

    es.addEventListener("snapshot", (e) => {
      if (this.es !== es) return;
      const s = parse(e);
      this.onSnapshot(id, isSnapshot(s) ? s : null);
      this.sync();
    });
    for (const name of GAME_EVENTS) {
      es.addEventListener(name, (e) => {
        // "error" juga dipakai EventSource untuk gangguan koneksi (Event biasa, bukan MessageEvent)
        if (this.es !== es || !(e instanceof MessageEvent)) return;
        const seq = Number(e.lastEventId);
        if (seq) {
          if (seq <= this.lastId) return; // sudah diterima sebelum sambung ulang
          this.lastId = seq;
        }
        const d = parse(e);
        if (d === null || typeof d !== "object") return;
        this.onEvent(name, d);
        this.sync();
      });
    }
    es.onerror = (e) => {
      if (this.es !== es || e instanceof MessageEvent) return;
      if (es.readyState === EventSource.CLOSED) {
        this.onStreamDown(id); // mis. respons non-200: browser tidak mencoba lagi
        this.sync();
      } else {
        // browser menyambung ulang sendiri dan mengirim Last-Event-ID. Timer stall dipasang
        // sekali saat koneksi pertama kali putus; error berikutnya (tiap percobaan ulang
        // browser) tidak boleh me-reset-nya, supaya server yang mati lama tetap terdeteksi.
        if (this.connOpen) {
          this.connOpen = false;
          this.armStall(id, STALL_MS);
        }
        this.link = this.hasSnapshot ? "reconnecting" : "connecting";
        this.sync();
      }
    };
  }

  private dropStream() {
    clearTimeout(this.stallTimer);
    clearTimeout(this.retryTimer);
    this.es?.close();
    this.es = null;
    this.connOpen = false;
    this.link = "off";
  }

  /** Koneksi yang tidak kunjung mengirim snapshot dianggap putus. */
  private armStall(id: string, ms: number) {
    clearTimeout(this.stallTimer);
    this.stallTimer = setTimeout(() => {
      if (this.id === id && this.es && !this.connOpen) {
        this.onStreamDown(id);
        this.sync();
      }
    }, ms);
  }

  private untilConnected() {
    if (this.connOpen) return Promise.resolve();
    return new Promise<void>((ok, fail) => this.waiters.push({ ok, fail }));
  }

  private settleWaiters(err?: unknown) {
    const ws = this.waiters;
    this.waiters = [];
    for (const w of ws) {
      if (err) w.fail(err);
      else w.ok();
    }
  }

  private onStreamDown(id: string) {
    this.dropStream();
    this.settleWaiters(new ApiError(0, "stream", "stream unavailable"));
    if (this.id !== id) return;

    if (this.resuming) {
      const loud = this.resuming === "loud";
      this.resuming = null;
      writeKey(ACTIVE_KEY, null);
      if (loud) this.fail("Couldn't pick up the run", new ApiError(0, "stream", ""));
      else this.toEmpty();
      return;
    }
    // idle: stream dibuka lagi saat Play. Setelah `end`: memang sudah ditutup.
    if (!PLAYING.has(this.status) || this.ended) return;

    const wait = RETRY_MS[this.retries++];
    if (wait === undefined) {
      this.queue = [];
      this.status = "error";
      this.problem = {
        title: "Connection lost",
        message: "Lost the live connection to the maze server. Generate a new maze to try again.",
      };
      this.log("err", "stream lost · gave up reconnecting");
      return;
    }
    this.link = "reconnecting";
    this.log("err", `stream dropped · reconnecting in ${wait / 1000}s`);
    this.retryTimer = setTimeout(() => {
      if (this.id !== id || !PLAYING.has(this.status) || this.es) return;
      this.openStream(id, this.lastId);
      this.sync();
    }, wait);
  }

  private onSnapshot(id: string, s: Snapshot | null) {
    clearTimeout(this.stallTimer);
    this.connOpen = true;
    this.link = "live";
    this.retries = 0;
    if (this.hasSnapshot) {
      // sambung ulang: snapshot diabaikan, event yang terlewat menyusul
      this.settleWaiters();
      return;
    }

    if (this.resuming) {
      const loud = this.resuming === "loud";
      if (!s) {
        this.onStreamDown(id);
        return;
      }
      this.resuming = null;
      this.hasSnapshot = true;
      if (s.status !== "queued" && s.status !== "running") {
        // sudah selesai sejak terakhir dilihat
        writeKey(ACTIVE_KEY, null);
        this.toEmpty();
        if (loud) toast.info("Your previous run just ended. Generate a new maze to play again.");
        return;
      }
      this.loadMap(s);
      this.lastId = s.seq; // event dengan id <= seq sudah tercermin di snapshot
      this.status = "running";
      this.startedAt = performance.now();
      this.setPose("think");
      writeKey(ACTIVE_KEY, s.game_id);
      this.log("sys", `── picked up a run in progress · ${s.stats.steps} steps so far ──`);
      this.settleWaiters();
      return;
    }

    this.hasSnapshot = true;
    if (s && (s.status === "expired" || s.status === "ended") && (this.status === "idle" || this.status === "generating")) {
      this.expire();
    }
    this.settleWaiters();
  }

  private onEvent(name: GameEventName, d: object) {
    switch (name) {
      case "step": {
        const e = d as GameEvents["step"];
        this.queue.push({ k: "step", to: [e.x, e.y], revealed: Array.isArray(e.revealed) ? e.revealed : [], dur: STEP_MS });
        break;
      }
      case "bump": {
        const e = d as GameEvents["bump"];
        this.queue.push({ k: "bump", at: [e.x, e.y], dir: e.dir, dur: BUMP_MS });
        break;
      }
      case "end": {
        const e = d as GameEvents["end"];
        this.ended = true;
        this.dropStream(); // WAJIB: tanpa ini EventSource terus menyambung ulang
        writeKey(ACTIVE_KEY, null);
        clearTimeout(this.stopTimer);
        if (this.stopAsked) {
          // pemain menekan Stop: jangan buat menunggu sisa animasi
          this.flush();
          this.finish(e);
        } else {
          this.later(() => this.finish(e));
        }
        break;
      }
      default:
        this.later(() => this.apply(name, d));
    }
  }

  /** Selama game diputar, event masuk antrean supaya sinkron dengan animasi; selain itu langsung. */
  private later(run: () => void) {
    if (PLAYING.has(this.status)) this.queue.push({ k: "do", run, dur: 0 });
    else run();
  }

  private apply(name: GameEventName, d: object) {
    switch (name) {
      case "queued": {
        const e = d as GameEvents["queued"];
        this.waiting = e.position;
        this.setPose("think");
        this.log("sys", `model busy · you're #${e.position} in line`);
        break;
      }
      case "start": {
        const e = d as GameEvents["start"];
        this.round = e.round;
        if (isWalk(e.walk)) this.walk = e.walk;
        if (this.status === "starting") this.status = "running";
        this.log("sys", `── run started · round ${e.round}${this.walk === "cell" ? " · step by step" : ""} ──`);
        break;
      }
      case "round": {
        const e = d as GameEvents["round"];
        this.round = e.round;
        this.log("sys", `── round ${e.round} · ${ROUND_WHY[e.reason] ?? e.reason} ──`);
        break;
      }
      case "thinking": {
        const e = d as GameEvents["thinking"];
        this.calls = Math.max(this.calls, e.call);
        this.setPose("think");
        break;
      }
      case "thought": {
        const text = (d as GameEvents["thought"]).text?.trim();
        this.waiting = null;
        if (text) this.log("think", text);
        break;
      }
      case "move": {
        this.waiting = null;
        this.setPose("idle");
        this.logMove(d as GameEvents["move"]);
        break;
      }
      case "refused": {
        const e = d as GameEvents["refused"];
        this.waiting = null;
        this.setPose("confused");
        this.log("guard", `${e.dir} refused · ${e.reason}`);
        break;
      }
      case "error": {
        const e = d as GameEvents["error"];
        this.log("err", `${e.code} · ${e.message}`);
        break;
      }
    }
  }

  private logMove(e: GameEvents["move"]) {
    const at = fmtP([e.pos.x, e.pos.y]);
    const notes = [e.guided && "followed the hint", e.overridden && "corrected by the guard"].filter(Boolean);
    const tail = notes.length ? ` · ${notes.join(" · ")}` : "";
    if (e.result === "wall") this.log("bump", `${e.dir} · hit a wall at ${at}${tail}`);
    else if (e.result === "exit") this.log("win", `${e.dir} ×${e.cells} -> exit ${at}${tail}`);
    else this.log("move", `${e.dir.padEnd(5, " ")} ×${e.cells} -> ${at}${tail}`);
  }

  private finish(e: GameEvents["end"]) {
    this.queue = [];
    this.eT = 0;
    this.waiting = null;
    this.stopAsked = false;
    clearTimeout(this.stopTimer);
    if (e.reason === "expired") {
      this.expire();
      return;
    }
    const s = e.stats ?? this.localStats();
    this.steps = s.steps;
    this.wallHits = s.wall_hits;
    this.calls = s.model_calls;
    this.result = { reason: e.reason, stats: s, durationMs: e.duration_ms ?? 0, shortest: this.shortest };
    this.status = "done";
    this.setPose(e.reason === "exit" ? "win" : e.reason === "limit" || e.reason === "error" ? "confused" : "idle");

    const secs = ((e.duration_ms ?? 0) / 1000).toFixed(1);
    switch (e.reason) {
      case "exit":
        this.log("win", `escaped at ${fmtP(this.exit)} · shortest route was ${this.shortest} steps`);
        break;
      case "stopped":
        this.log("sys", "── run stopped ──");
        break;
      case "limit":
        this.log("err", "gave up · the model got stuck and hit the move limit");
        break;
      case "error":
        this.log("err", "run ended · the model failed twice in a row");
        break;
      case "interrupted":
        this.log("err", "run interrupted · the server restarted");
        break;
    }
    this.log(
      "out",
      `${s.steps} steps · ${s.wall_hits} wall hits · map ${s.mapped_pct}% · ${s.model_calls} model calls in ${secs}s`,
    );
    this.log("sys", "press new maze to try another one, or reset");
  }

  /* ── pemutaran ─────────────────────────────────────────────────────── */

  private setPose(p: Pose) {
    if (p === this.pose) return;
    this.pose = p;
    this.poseT = 0;
  }

  /** Selesaikan satu animasi: pindahkan robot, buka kabut, hitung statistik. */
  private land(a: Anim) {
    if (a.k === "step") {
      this.pos = a.to;
      this.trail.add(this.key(a.to));
      this.steps++;
      for (const [x, y, v] of a.revealed) this.reveal(x, y, v);
    } else if (a.k === "bump") {
      this.hitWall(a);
    }
  }

  /** Backend menghitung tabrakan sebagai satu langkah juga (stats.steps = sel + tabrakan). */
  private hitWall(a: Extract<Anim, { k: "bump" }>) {
    if (a.hit) return;
    a.hit = true;
    this.steps++;
    this.wallHits++;
  }

  private reveal(x: number, y: number, v: Cell) {
    if (y < 0 || y >= this.h || x < 0 || x >= this.w) return;
    const was = this.memory[y][x];
    this.memory[y][x] = v;
    if (v === 0 && was !== 0) this.knownPath++;
    const q = Math.floor((this.knownPath / Math.max(1, this.totalPath)) * 4);
    if (q > this.mapMark && q < 4) {
      this.mapMark = q;
      this.log("map", `map ${q * 25}% known · ${this.knownPath}/${this.totalPath} path cells`);
    }
  }

  /** Jalankan seluruh antrean seketika (setelah Stop). */
  private flush() {
    while (this.queue.length) {
      const a = this.queue.shift()!;
      if (a.k === "do") a.run();
      else this.land(a);
    }
    this.eT = 0;
  }

  private localStats(): Stats {
    return {
      steps: this.steps,
      wall_hits: this.wallHits,
      mapped_pct: Math.round((this.knownPath / Math.max(1, this.totalPath)) * 100),
      game_ms: 0,
      model_calls: this.calls,
      rounds: this.round,
    };
  }

  private elapsed() {
    return this.startedAt ? Math.round(performance.now() - this.startedAt) : 0;
  }

  step(dt: number) {
    if (this.status === "generating") {
      this.stepGen(dt);
      this.sync();
      return;
    }
    if (!PLAYING.has(this.status)) return;
    this.clock += dt;
    this.poseT += dt;
    let left = dt;
    while (this.queue.length && PLAYING.has(this.status)) {
      const a = this.queue[0];
      if (a.k === "do") {
        this.queue.shift();
        a.run();
        continue;
      }
      if (this.eT === 0 && a.k === "bump") {
        this.pos = a.at; // selaraskan dengan posisi di server
        this.hitWall(a); // efek benturan digambar sejak awal animasi, jadi angkanya ikut naik di sini
      }
      const need = a.dur - this.eT;
      if (left < need) {
        this.eT += left;
        break;
      }
      left -= need;
      this.eT = 0;
      this.queue.shift();
      this.land(a);
    }
    this.sync();
  }
}

let instance: MazeGame | null = null;

export function getGame() {
  instance ??= new MazeGame();
  return instance;
}

export const SERVER_SNAPSHOT: GameSnapshot = {
  status: "empty",
  w: DEFAULT_W,
  h: DEFAULT_H,
  hasMap: false,
  steps: 0,
  wallHits: 0,
  calls: 0,
  round: 1,
  knownPath: 0,
  totalPath: 0,
  waiting: null,
  choice: null,
  difficulty: null,
  junctions: null,
  deadEnds: null,
  walkChoice: "corridor",
  walk: null,
  link: "off",
  server: "unknown",
};
export const EMPTY_LINES: LogLine[] = [];
