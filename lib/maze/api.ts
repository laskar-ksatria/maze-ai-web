/**
 * Lapisan data labirin. Saat integrasi, cukup arahkan MAZE_ENDPOINT ke backend
 * asli (atau proxy-kan /api/maze); bentuk respons minimal { seed: number }.
 */
export const MAZE_ENDPOINT = "/api/maze";
export const REQUEST_TIMEOUT_MS = 10_000;

export type MazeSpec = { seed: number };

export async function requestMaze(signal?: AbortSignal): Promise<MazeSpec> {
  const res = await fetch(MAZE_ENDPOINT, { cache: "no-store", signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`server responded ${res.status}`);
  const data: unknown = await res.json();
  const seed = (data as { seed?: unknown } | null)?.seed;
  if (typeof seed !== "number" || !Number.isFinite(seed)) throw new Error("unexpected response");
  return { seed: seed >>> 0 };
}
