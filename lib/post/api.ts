/**
 * Klien Tukang Pos di pixel-maze-backend. Satu ban berjalan, ditonton semua pengunjung.
 * Rujukan: docs/frontend-post-api.md di repo backend. Lewat proxy /api/maze/* seperti Maze.
 */
import { ApiError, getSessionId, REQUEST_TIMEOUT_MS } from "@/lib/maze/api";

const BASE = "/api/maze/post";
export const POST_STREAM_URL = `${BASE}/stream`;

export type Verdict = "spam" | "ham";
export type SpamCategory = "scam" | "phishing" | "promo" | "gambling" | "loan";
export type Category = SpamCategory | "none";

export type PostResult = {
  verdict: Verdict;
  /** 0–1. null = model tidak memberi angka (p_missing) */
  p_spam: number | null;
  /** null = spam tanpa kategori yang jelas */
  category: Category | null;
  /** nama kategori dalam bahasa Indonesia */
  category_id: string | null;
  /** model = jawaban model; fallback = aturan kata; mock = backend tanpa model */
  source: "model" | "fallback" | "mock";
  reason: "timeout" | "llm_down" | "bad_output" | null;
  p_missing: boolean;
  latency_ms: number | null;
};

export type PostItem = {
  id: string;
  /** nomor urut sejak server start: pakai ini sebagai key, bukan id */
  seq: number;
  origin: "user" | "random";
  name: string | null;
  text: string;
  words: number;
  display_ms: number;
  shown_at: string;
  result: PostResult;
  /** kunci jawaban, hanya untuk origin "random" */
  truth: { label: Verdict; category: Category } | null;
};

export type PostQueue = { length: number; ids: string[] };

export type PostStats = {
  since: string;
  items: number;
  user_items: number;
  by_source: Record<PostResult["source"], number>;
  random_scored: number;
  random_correct: number;
  random_accuracy: number | null;
  spam_shredded: number;
  ham_delivered: number;
  avg_latency_ms: number | null;
};

export type PostSnapshot = {
  status: "running" | "paused";
  threshold: number;
  categories: Record<Category, string>;
  current: (PostItem & { elapsed_ms: number }) | null;
  /** terbaru dulu, tanpa `current` */
  history: PostItem[];
  queue: PostQueue;
  stats: PostStats;
  limits: { max_chars: number; cooldown_sec: number; max_pending: number };
};

/** Data tiap event SSE. */
export type PostEvents = {
  snapshot: PostSnapshot;
  item: PostItem;
  queue: PostQueue;
  stats: PostStats;
  paused: object;
  resumed: object;
  purge: object;
};
export type PostEventName = keyof PostEvents;

export const POST_EVENTS = [
  "snapshot",
  "item",
  "queue",
  "stats",
  "paused",
  "resumed",
  "purge",
] as const satisfies readonly PostEventName[];

export type Sent = { id: string; position: number; eta_ms: number };

export class PostError extends ApiError {
  constructor(
    status: number,
    code: string,
    message: string,
    /** hanya untuk code "rate_limited" */
    public retryAfterSec: number | null = null,
  ) {
    super(status, code, message);
    this.name = "PostError";
  }
}

async function call(path: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Accept: "application/json", "X-Session-Id": getSessionId(), ...init.headers },
    });
  } catch (err) {
    const late = err instanceof DOMException && err.name === "TimeoutError";
    throw new PostError(0, late ? "timeout" : "network", "request failed");
  }
  if (res.ok) return res;
  const body: { error?: { code?: string; message?: string; retry_after_sec?: number } } | null = await res
    .json()
    .catch(() => null);
  const e = body?.error;
  throw new PostError(res.status, e?.code ?? `http_${res.status}`, e?.message ?? res.statusText, e?.retry_after_sec ?? null);
}

/** Kirim pesan. `name` boleh kosong: backend memberi nama Pengunjung-XXXX. */
export async function sendMessage(text: string, name?: string): Promise<Sent> {
  const res = await call("/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(name?.trim() ? { text, name } : { text }),
  });
  return res.json();
}

/** Batalkan pesan sendiri yang masih menunggu (204, tanpa body). */
export async function cancelMessage(id: string): Promise<void> {
  await call(`/messages/${id}`, { method: "DELETE" });
}

/** Panjang pesan seperti yang dihitung backend: per karakter Unicode, bukan text.length. */
export const countChars = (text: string) => [...text.trim()].length;

/**
 * Setelah EventSource gagal, minta snapshot sekali untuk tahu alasannya.
 * null = ban sebenarnya bisa dijangkau.
 */
export async function postErrorCode(): Promise<string | null> {
  try {
    const body: { status?: string } = await (await call("", {})).json();
    return body.status === "disabled" ? "post_disabled" : null;
  } catch (err) {
    return err instanceof PostError ? err.code : "network";
  }
}

/** Milidetik per kata. 230 ms, lebih cepat untuk pesan panjang supaya cap sempat terlihat. */
export const msPerWord = (item: PostItem) => Math.min(230, (item.display_ms - 3_000) / item.words);
