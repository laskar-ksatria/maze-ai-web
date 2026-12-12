/**
 * Klien kebun bersama (`farms/main`) di backend pixel-maze-backend. Satu kebun, ditonton semua
 * pengunjung; hanya dibaca, tidak ada kontrol dari browser. Lewat proxy /api/maze/* seperti Maze.
 */
import type { CropType, Dir } from "@/lib/farm/layout";
import { COLS, ROWS } from "@/lib/farm/layout";

const BASE = "/api/maze/farms/main";
export const FARM_STREAM_URL = `${BASE}/stream`;

export type Phase = "morning" | "day" | "afternoon" | "night";
export type Tool = "water" | "sow" | "harvest" | "feed" | "refill_water" | "deposit" | "sleep" | "wait";
export type RobotMode = "think" | "walk" | "act" | "sleep";
export type FeederName = "chickens" | "cows" | "fish";
export type Target = { x: number; y: number };

export type FarmTime = { T: number; day: number; clock: string; phase: Phase; bedtime: boolean };
export type RobotInfo = { tank: number; feed: number; bag: number; mode: RobotMode; inside: boolean };
export type CropInfo = { x: number; y: number; type: CropType | null; stage: number; wet: boolean };
export type Need = { label: string; score: number };
export type Stats = Record<Tool, number>;

export type Decision = {
  call: number;
  /** model = jawaban model; teacher_* = aturan cadangan; mock = backend tanpa model */
  source: "model" | "teacher_timeout" | "teacher_invalid" | "mock";
  thought: string;
  tool: Tool;
  target: Target | null;
  route: string;
  route_corrected: boolean;
  latency_ms: number | null;
};

export type FarmSnapshotData = {
  id: string;
  status: "running" | "paused";
  width: number;
  height: number;
  map: number[][];
  time: FarmTime;
  robot: RobotInfo & { x: number; y: number };
  crops: (CropInfo & { bed: CropType })[];
  feeders: { name: FeederName; x: number; y: number; full: boolean }[];
  needs: Need[];
  stats_today: Stats;
  decision: Decision | null;
};

export type DaySummary = {
  day: number;
  tasks: Stats;
  decisions: number;
  by_source: Record<Decision["source"], number>;
  latency_ms: { avg: number | null; p95: number | null };
};

/** Data tiap event SSE. */
export type FarmEvents = {
  snapshot: FarmSnapshotData;
  clock: FarmTime;
  thinking: { call: number };
  decision: Decision;
  step: { x: number; y: number; t_ms: number };
  act: { tool: Tool; target: Target | null; dur_ms: number };
  crop: CropInfo;
  feeder: { name: FeederName; full: boolean };
  robot: RobotInfo;
  needs: Need[];
  day_end: DaySummary;
  paused: object;
  resumed: object;
};
export type FarmEventName = keyof FarmEvents;

export const FARM_EVENTS = [
  "snapshot",
  "clock",
  "thinking",
  "decision",
  "step",
  "act",
  "crop",
  "feeder",
  "robot",
  "needs",
  "day_end",
  "paused",
  "resumed",
] as const satisfies readonly FarmEventName[];

/** Validasi bentuk minimal supaya canvas dan panel tidak membaca data yang tidak ada. */
export function isFarmSnapshot(s: unknown): s is FarmSnapshotData {
  const v = s as FarmSnapshotData | null;
  return (
    !!v &&
    v.width === COLS &&
    v.height === ROWS &&
    Array.isArray(v.map) &&
    v.map.length === ROWS &&
    v.map.every((r) => Array.isArray(r) && r.length === COLS) &&
    Array.isArray(v.crops) &&
    Array.isArray(v.feeders) &&
    Array.isArray(v.needs) &&
    Number.isFinite(v.time?.T) &&
    Number.isFinite(v.robot?.x) &&
    Number.isFinite(v.robot?.y)
  );
}

/**
 * EventSource tidak memberi tahu alasan gagal, jadi setelah stream ditolak snapshot diminta
 * sekali untuk membaca kode errornya. null = kebun sebenarnya bisa dijangkau.
 */
export async function farmErrorCode(): Promise<string | null> {
  try {
    const res = await fetch(BASE, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (res.ok) return null;
    const body: { error?: { code?: string } } | null = await res.json().catch(() => null);
    return body?.error?.code ?? `http_${res.status}`;
  } catch {
    return "network";
  }
}

const STEPS: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** "left 5, up 3" → sel-sel yang dilewati dari (x, y). Bagian yang tidak dikenal dilewati. */
export function routeCells(x: number, y: number, route: string): [number, number][] {
  const out: [number, number][] = [];
  for (const leg of route.split(",")) {
    const [dir, n] = leg.trim().split(/\s+/);
    const d = STEPS[dir as Dir];
    if (!d) continue;
    for (let i = 0; i < Math.min(Number(n) || 0, COLS); i++) {
      x += d[0];
      y += d[1];
      out.push([x, y]);
    }
  }
  return out;
}
