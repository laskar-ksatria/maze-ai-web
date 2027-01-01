/**
 * Contoh perjalanan robot di satu labirin kecil yang tetap, untuk penjelasan di bawah demo. Ini
 * ilustrasi, bukan model aslinya: robotnya menelusuri lorong (DFS) dengan pengetahuan yang sama,
 * hanya sel di sebelahnya. Semuanya dihitung di muka, jadi keadaan di titik mana pun fungsi murni dari
 * kemajuan gulir, dan menggulir balik berarti berjalan mundur.
 */
import { carveMaze, type P } from "@/lib/maze/carve";

/** Satu gerak dalam perjalanan. `at` dan `span` dalam satuan langkah. */
type Beat = { k: "look" | "fork" | "step" | "stuck" | "win"; from: P; to: P; at: number; span: number; back: boolean };

export type Walk = {
  w: number;
  h: number;
  grid: number[][];
  exit: P;
  beats: Beat[];
  /** panjang seluruh perjalanan (satuan langkah) */
  length: number;
  /** kapan tiap sel pertama kali terlihat, diinjak, dan dilewati lagi saat mundur; Infinity = tidak pernah */
  seen: Float32Array;
  trod: Float32Array;
  retrod: Float32Array;
  /** awal tiap keterangan: melihat, memetakan, buntu, keluar */
  marks: [number, number, number, number];
};

const AROUND: P[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
/** berapa langkah yang "dihabiskan" untuk menengok, memilih cabang, berpikir di jalan buntu, dan bersorak */
const SPAN = { look: 2, fork: 0.8, step: 1, stuck: 2.4, win: 5 };

export type Plan = { seed: number; w: number; h: number; exit: P; /** urutan arah yang dicoba lebih dulu */ prefer: number[] };

export function planWalk({ seed, w, h, exit, prefer }: Plan): Walk {
  const grid = carveMaze(seed, w, h, 0);
  const seen = new Float32Array(w * h).fill(Infinity);
  const trod = new Float32Array(w * h).fill(Infinity);
  const retrod = new Float32Array(w * h).fill(Infinity);
  const beats: Beat[] = [];
  const marks: Walk["marks"] = [0, 0, 0, 0];
  let at = 0;
  const add = (k: Beat["k"], from: P, to: P, back = false) => {
    beats.push({ k, from, to, at, span: SPAN[k], back });
    at += SPAN[k];
  };
  const look = ([x, y]: P) => {
    for (const [a, b] of [[0, 0], ...AROUND]) {
      const i = (y + b) * w + x + a;
      seen[i] = Math.min(seen[i], at);
    }
  };

  let here: P = [1, 1];
  const path: P[] = [here];
  look(here);
  trod[w + 1] = 0;
  add("look", here, here);
  while (here[0] !== exit[0] || here[1] !== exit[1]) {
    const [x, y] = here;
    const open = prefer.map((d) => AROUND[d]).filter(([a, b]) => grid[y + b][x + a] === 0 && trod[(y + b) * w + x + a] === Infinity);
    if (open.length) {
      if (open.length > 1) add("fork", here, here);
      const to: P = [x + open[0][0], y + open[0][1]];
      // sel baru terlihat saat robot sudah separuh jalan ke sana
      add("step", here, to);
      here = to;
      path.push(to);
      trod[to[1] * w + to[0]] = at;
      look(to);
      if (!marks[1] && path.length > 7) marks[1] = at;
      continue;
    }
    // jalan buntu: mundur sepanjang jejak sampai ada lorong yang belum dicoba
    if (path.length < 2) break;
    if (!beats.at(-1)?.back) {
      if (!marks[2] && path.length > 4) marks[2] = at;
      add("stuck", here, here);
    }
    path.pop();
    const to = path[path.length - 1];
    retrod[y * w + x] = Math.min(retrod[y * w + x], at);
    add("step", here, to, true);
    here = to;
  }
  marks[3] = at;
  add("win", here, here);
  return { w, h, grid, exit, beats, length: at, seen, trod, retrod, marks };
}

/** Keadaan pada satu titik perjalanan (satuan langkah). */
export function walkAt(walk: Walk, u: number) {
  let i = walk.beats.length - 1;
  while (i > 0 && walk.beats[i].at > u) i--;
  const beat = walk.beats[i];
  return { beat, k: Math.min(1, Math.max(0, (u - beat.at) / beat.span)) };
}

/** Langkah yang sudah diambil dan bagian lorong yang sudah terpetakan, untuk baris status. */
export function tally(walk: Walk, u: number) {
  let steps = 0;
  for (const b of walk.beats) if (b.k === "step" && b.at + b.span <= u) steps++;
  let open = 0;
  let known = 0;
  for (let y = 0; y < walk.h; y++)
    for (let x = 0; x < walk.w; x++)
      if (walk.grid[y][x] === 0) {
        open++;
        if (walk.seen[y * walk.w + x] <= u) known++;
      }
  return { steps, mapped: Math.round((known / open) * 100) };
}

/** Labirin contoh: lebar untuk layar besar, tegak untuk HP. Dipilih karena jalannya lengkap: buntu, mundur, keluar. */
export const PLANS = {
  wide: { seed: 2083, w: 21, h: 13, exit: [1, 11], prefer: [0, 1, 2, 3] },
  tall: { seed: 415, w: 11, h: 13, exit: [9, 11], prefer: [0, 3, 1, 2] },
} satisfies Record<string, Plan>;
export type PlanName = keyof typeof PLANS;
