/**
 * Proxy ke backend Maze AI, Farm AI, dan Mail AI (pixel-maze-backend). URL dan API key backend hanya ada di
 * server (MAZE_API_URL / MAZE_API_KEY), browser cukup memanggil /api/maze/*.
 *
 * Hanya endpoint yang dipakai frontend yang diteruskan (bukan proxy terbuka), dengan
 * query yang dikenal saja. IP dan user agent pengunjung ikut dikirim supaya rate limit
 * dan hitungan pengunjung di backend tetap per orang, bukan per server ini.
 */
import type { NextRequest } from "next/server";

const BASE = (process.env.MAZE_API_URL ?? "").trim().replace(/\/+$/, "");
const KEY = (process.env.MAZE_API_KEY ?? "").trim();

/** Stream SSE bisa berjalan lama. Saat batas platform tercapai, EventSource menyambung lagi dengan Last-Event-ID. */
export const maxDuration = 300;

const CONNECT_TIMEOUT_MS = 10_000;
/** Sama dengan batas body backend (MAX_BODY_BYTES). */
const MAX_BODY_BYTES = 4 * 1024;

type Route = { method: "GET" | "POST" | "DELETE"; path: RegExp; query?: string[]; stream?: true; open?: true };

const ID = "[0-9A-Za-z-]{1,64}";
const ROUTES: Route[] = [
  { method: "POST", path: /^games$/ },
  { method: "GET", path: /^games$/, query: ["limit"] },
  { method: "GET", path: new RegExp(`^games/${ID}$`) },
  { method: "POST", path: new RegExp(`^games/${ID}/(start|stop)$`) },
  { method: "GET", path: new RegExp(`^games/${ID}/stream$`), query: ["last_event_id"], stream: true },
  // kebun bersama: hanya ditonton. `reset` butuh X-Admin-Key dan sengaja tidak diteruskan.
  { method: "GET", path: /^farms\/main$/ },
  { method: "GET", path: /^farms\/main\/stream$/, stream: true },
  // Tukang Pos: satu ban bersama. `post/admin/*` butuh X-Admin-Key dan sengaja tidak diteruskan.
  { method: "GET", path: /^post$/ },
  { method: "GET", path: /^post\/stream$/, query: ["last_event_id"], stream: true },
  { method: "POST", path: /^post\/messages$/ },
  { method: "DELETE", path: /^post\/messages\/u_[0-9a-z]{12}$/ },
  { method: "POST", path: /^visits$/ },
  { method: "GET", path: /^health$/, open: true },
];

/** Header dari browser yang diteruskan apa adanya. */
const PASS = ["accept", "content-type", "x-session-id", "last-event-id", "user-agent"];

const fail = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

/** Di Vercel, x-real-ip / x-forwarded-for ditulis ulang oleh platform, jadi tidak bisa dipalsukan pengunjung. */
function clientIp(req: NextRequest) {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  const route = ROUTES.find((r) => r.method === req.method && r.path.test(path));
  if (!route) return fail(404, "not_found", "Unknown endpoint");
  if (!BASE || (!route.open && !KEY)) return fail(500, "not_configured", "MAZE_API_URL / MAZE_API_KEY is not set");

  const target = new URL(route.open ? `${BASE}/${path}` : `${BASE}/api/${path}`);
  for (const name of route.query ?? []) {
    const v = req.nextUrl.searchParams.get(name);
    if (v !== null) target.searchParams.set(name, v);
  }

  const headers = new Headers();
  for (const name of PASS) {
    const v = req.headers.get(name);
    if (v) headers.set(name, v);
  }
  if (!route.open) headers.set("x-api-key", KEY);
  const ip = clientIp(req);
  if (ip) {
    headers.set("x-forwarded-for", ip);
    headers.set("x-real-ip", ip);
  }

  let body: string | undefined;
  if (req.method === "POST") {
    body = await req.text();
    if (body.length > MAX_BODY_BYTES) return fail(413, "payload_too_large", "Request body too large");
    if (!body) {
      body = undefined;
      headers.delete("content-type");
    }
  }

  // batal bila pengunjung menutup koneksi, atau backend tidak menjawab header dalam 10 dtk
  const ctrl = new AbortController();
  const relay = () => ctrl.abort();
  req.signal.addEventListener("abort", relay, { once: true });
  const timer = setTimeout(() => ctrl.abort(), CONNECT_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(target, { method: req.method, headers, body, signal: ctrl.signal, cache: "no-store" });
  } catch {
    req.signal.removeEventListener("abort", relay);
    if (req.signal.aborted) return new Response(null, { status: 499 });
    return ctrl.signal.aborted
      ? fail(504, "upstream_timeout", "The maze server took too long to answer")
      : fail(502, "upstream_unreachable", "Couldn't reach the maze server");
  } finally {
    clearTimeout(timer);
  }

  const out = new Headers({ "Cache-Control": "no-store" });
  const type = res.headers.get("content-type");
  if (type) out.set("Content-Type", type);
  if (route.stream && res.ok) {
    // no-transform: jangan dikompres/di-buffer di jalan, event harus sampai satu per satu
    out.set("Cache-Control", "no-cache, no-transform");
    out.set("X-Accel-Buffering", "no");
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export { proxy as GET, proxy as POST, proxy as DELETE };
