/**
 * Klien REST + SSE untuk backend Maze AI (pixel-maze-backend).
 * Rujukan: docs/frontend-api.md di repo backend.
 *
 * Browser tidak pernah memegang URL atau API key backend: semua lewat proxy
 * /api/maze/* (app/api/maze/[...path]/route.ts) yang menambahkan key di server.
 */

const BASE = "/api/maze";
export const REQUEST_TIMEOUT_MS = 10_000;

/* ── tipe data backend ───────────────────────────────────────────────── */

export type Point = { x: number; y: number };
/** -1 belum diketahui (kabut), 0 jalan, 1 dinding */
export type Cell = -1 | 0 | 1;
export type Dir = "up" | "down" | "left" | "right";
export type GameStatus = "ready" | "queued" | "running" | "ended" | "expired";
/** normal = recursive backtracker; hard = growing tree, jauh lebih banyak percabangan */
export type Difficulty = "normal" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["normal", "hard"];
export const isDifficulty = (v: unknown): v is Difficulty => v === "normal" || v === "hard";
/**
 * corridor = satu panggilan model menyusuri lorong sampai persimpangan (`/start`);
 * cell = model memutuskan setiap sel (`/start-step`, uji coba di backend).
 */
export type Walk = "corridor" | "cell";
export const isWalk = (v: unknown): v is Walk => v === "corridor" || v === "cell";
export type EndReason = "exit" | "stopped" | "limit" | "error" | "expired" | "interrupted";

export type Stats = {
  steps: number;
  wall_hits: number;
  mapped_pct: number;
  game_ms: number;
  model_calls: number;
  rounds: number;
};

export type Snapshot = {
  game_id: string;
  status: GameStatus;
  level: string;
  /** opsional: backend lama belum mengirim field difficulty/junctions/dead_ends/walk */
  difficulty?: Difficulty;
  /** "corridor" juga untuk game yang belum di-start */
  walk?: Walk;
  width: number;
  height: number;
  start: Point;
  exit: Point;
  shortest_path: number;
  /** sel dengan 3–4 jalan terbuka */
  junctions?: number;
  dead_ends?: number;
  grid: number[][];
  memory: Cell[][];
  pos: Point;
  stats: Stats;
  reason: EndReason | null;
  created_at: string;
  /** nomor event terakhir yang sudah tercermin di snapshot ini */
  seq: number;
};

export type GameSummary = {
  game_id: string;
  status: GameStatus;
  reason: EndReason | null;
  level: string;
  difficulty?: Difficulty;
  walk?: Walk;
  shortest_path: number;
  junctions?: number;
  stats: Stats;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
};

export type Health = {
  status: "ok" | "degraded";
  llm: "up" | "down";
  mongo: "up" | "down";
  mode: "http" | "mock";
};

/** Data tiap event SSE (selain `snapshot`). */
export type GameEvents = {
  queued: { position: number };
  start: { round: number; walk?: Walk };
  round: { round: number; reason: "steps" | "no_tool_call" | "guard" };
  thinking: { call: number };
  thought: { call: number; text: string };
  step: { x: number; y: number; t_ms: number; revealed: [number, number, Cell][] };
  bump: { x: number; y: number; dir: Dir; t_ms: number };
  move: {
    call: number;
    dir: Dir;
    result: "moved" | "wall" | "exit";
    cells: number;
    pos: Point;
    guided: boolean;
    overridden: boolean;
  };
  refused: { call: number; dir: Dir; reason: string };
  error: { code: string; message: string };
  end: { reason: EndReason; stats: Stats; duration_ms: number };
};
export type GameEventName = keyof GameEvents;

export const GAME_EVENTS = [
  "queued",
  "start",
  "round",
  "thinking",
  "thought",
  "step",
  "bump",
  "move",
  "refused",
  "error",
  "end",
] as const satisfies readonly GameEventName[];

/* ── error ───────────────────────────────────────────────────────────── */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isApiError = (err: unknown, code?: string): err is ApiError =>
  err instanceof ApiError && (code === undefined || err.code === code);

/** 429/503: server sibuk atau sebagian mati, cukup dicoba lagi sebentar. */
export const isBusy = (err: unknown) => err instanceof ApiError && (err.status === 429 || err.status === 503);

/** Pesan untuk pengunjung, per kode error backend (docs bagian 6) plus kegagalan jaringan. */
const MESSAGES: Record<string, string> = {
  invalid_session: "Your browser session was rejected. Reload the page and try again.",
  invalid_body: "The maze server couldn't read the request.",
  invalid_level: "That maze level isn't available.",
  invalid_difficulty: "That difficulty isn't available on this server.",
  invalid_query: "The request asked for an out-of-range value.",
  unauthorized: "The maze server rejected this site's API key.",
  not_owner: "This game belongs to another browser session.",
  game_not_found: "That game no longer exists on the server.",
  not_found: "The maze server doesn't know this endpoint.",
  invalid_state: "That game can't do this anymore. It may have expired or already ended.",
  payload_too_large: "The request was too large for the maze server.",
  too_many_active_games: "The server is full right now. Try again in a moment.",
  rate_limited: "Too many mazes in a short time. Wait a few seconds and try again.",
  llm_unavailable: "The AI model is offline right now. Try again in a moment.",
  store_unavailable: "The game database is unavailable right now. Try again in a moment.",
  shutting_down: "The maze server is restarting. Try again in a moment.",
  timeout: "The maze server took too long to answer.",
  network: "Couldn't reach the maze server. Check your connection and try again.",
  upstream_unreachable: "The maze server is unreachable right now. Try again in a moment.",
  upstream_timeout: "The maze server took too long to answer.",
  stream: "Couldn't open the live stream from the maze server.",
  bad_response: "The maze server sent something unexpected.",
  not_configured: "The maze server isn't configured for this site yet.",
};

export function describeError(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? (err.message || `Server error (${err.status}).`);
  return MESSAGES.network;
}

/* ── session ─────────────────────────────────────────────────────────── */

const SESSION_KEY = "maze_session_id";
let memorySession: string | null = null;

/** crypto.randomUUID hanya ada di secure context; mis. dev lewat IP LAN di HP tidak punya. */
function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** UUID v4 per browser, disimpan di localStorage (fallback: memori bila storage diblokir). */
export function getSessionId(): string {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = uuid();
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return (memorySession ??= uuid());
  }
}

function forgetSession() {
  memorySession = null;
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
}

/* ── fetch ───────────────────────────────────────────────────────────── */

type ApiInit = { method?: "GET" | "POST"; body?: object; signal?: AbortSignal; timeoutMs?: number };

async function api<T>(path: string, { method = "GET", body, signal, timeoutMs = REQUEST_TIMEOUT_MS }: ApiInit = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const relay = () => ctrl.abort();
  signal?.addEventListener("abort", relay, { once: true });
  try {
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        cache: "no-store",
        signal: ctrl.signal,
        headers: {
          Accept: "application/json",
          "X-Session-Id": getSessionId(),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (signal?.aborted) throw err; // dibatalkan pemanggil (mis. Reset)
      throw new ApiError(0, ctrl.signal.aborted ? "timeout" : "network", "request failed");
    }
    const data: { error?: { code?: string; message?: string } } | null = await res.json().catch(() => null);
    if (!res.ok) {
      const code = data?.error?.code ?? (res.status === 413 ? "payload_too_large" : `http_${res.status}`);
      if (code === "invalid_session") forgetSession(); // request berikutnya memakai UUID baru
      throw new ApiError(res.status, code, data?.error?.message ?? res.statusText);
    }
    if (data === null) throw new ApiError(res.status, "bad_response", "empty body");
    return data as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", relay);
  }
}

const gamePath = (id: string) => `/games/${encodeURIComponent(id)}`;

/**
 * Buat map baru (level default backend). Game `ready` lama milik session ini otomatis expired.
 * Tanpa `difficulty`, server memakai MAZE_DIFFICULTY.
 */
export async function createGame(difficulty: Difficulty | null, signal?: AbortSignal) {
  const s = await api<Snapshot>("/games", { method: "POST", body: difficulty ? { difficulty } : undefined, signal });
  if (!isSnapshot(s)) throw new ApiError(201, "bad_response", "malformed snapshot");
  return s;
}

/** Mulai game. walk "cell" memakai /start-step: satu panggilan model per sel. */
export const startGame = (id: string, walk: Walk = "corridor") =>
  api<{ status: "queued"; walk?: Walk }>(`${gamePath(id)}/${walk === "cell" ? "start-step" : "start"}`, { method: "POST" });
export const stopGame = (id: string) => api<{ status: "stopping" }>(`${gamePath(id)}/stop`, { method: "POST" });
export const listGames = (limit = 20) => api<{ games: GameSummary[] }>(`/games?limit=${limit}`);
export const recordVisit = () =>
  api<{ new_visitor: boolean; first_visit_today: boolean; date: string }>("/visits", { method: "POST" });

/** /health (publik di backend). 503 tetap membawa body (status "degraded"). null = server tidak terjangkau. */
export async function getHealth(): Promise<Health | null> {
  try {
    const res = await fetch(`${BASE}/health`, { cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const body = (await res.json()) as Partial<Health>;
    return body?.llm ? (body as Health) : null;
  } catch {
    return null;
  }
}

/**
 * Sambungan baru memakai ?last_event_id=. Saat EventSource menyambung sendiri, browser
 * mengirim header Last-Event-ID dan proxy meneruskannya.
 */
export function streamUrl(id: string, lastEventId?: number) {
  const q = lastEventId !== undefined ? `?last_event_id=${lastEventId}` : "";
  return `${BASE}${gamePath(id)}/stream${q}`;
}

/** Validasi bentuk minimal supaya canvas tidak membaca baris yang tidak ada. */
export function isSnapshot(s: unknown): s is Snapshot {
  const v = s as Snapshot | null;
  return (
    !!v &&
    typeof v.game_id === "string" &&
    Number.isInteger(v.width) &&
    Number.isInteger(v.height) &&
    v.width > 2 &&
    v.height > 2 &&
    Array.isArray(v.grid) &&
    v.grid.length === v.height &&
    v.grid.every((r) => Array.isArray(r) && r.length === v.width) &&
    Array.isArray(v.memory) &&
    v.memory.length === v.height &&
    v.memory.every((r) => Array.isArray(r) && r.length === v.width) &&
    !!v.start &&
    !!v.exit &&
    !!v.pos
  );
}
