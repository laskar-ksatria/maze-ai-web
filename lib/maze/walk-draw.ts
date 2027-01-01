/**
 * Menggambar perjalanan contoh (walk.ts) di satu canvas: yang terlihat robot sekarang tampil sebagai
 * batu sungguhan, yang sudah lewat menjadi blueprint di kepalanya, dan sisanya gelap.
 */
import { exitFrame, floorAt, spr, tile, wallMask, type Kit } from "@/lib/kit/kit";
import type { P } from "@/lib/maze/carve";
import { walkAt, type Walk } from "@/lib/maze/walk";

// Warna palet kit Maze (canvas tidak bisa memakai token Tailwind).
const SPECK = "#1b2030"; // panel-2: titik di sel yang belum diketahui
const LEARN = "76, 201, 240"; // sky: sel yang baru saja masuk peta
/** lama kilatan sel baru, dalam satuan langkah */
const LEARN_SPAN = 1.6;

const heading = ([x0, y0]: P, [x1, y1]: P) => (x1 > x0 ? "right" : x1 < x0 ? "left" : y1 > y0 ? "down" : "up");

/** Semua yang menentukan gambar di titik `u`. Kunci yang sama = gambar yang sama, jadi tidak perlu digambar ulang. */
export function walkFrame(walk: Walk, u: number, clock: number) {
  const { beat, k } = walkAt(walk, u);
  const x = Math.round((beat.from[0] + (beat.to[0] - beat.from[0]) * k) * 16);
  const y = Math.round((beat.from[1] + (beat.to[1] - beat.from[1]) * k) * 16);
  let tag = "idle";
  let t = Math.floor(clock / 300) * 300;
  let fx: string | null = null;
  if (beat.k === "step") {
    tag = `walk_${heading(beat.from, beat.to)}`;
    // empat frame jalan per dua sel, dari posisinya: berhenti menggulir berarti berhenti melangkah
    t = Math.floor((beat.at + k) * 4) * 75;
  } else if (beat.k === "fork") {
    tag = "remember";
    fx = "fx_remember";
  } else if (beat.k === "stuck") {
    tag = "confused";
    fx = "fx_question";
  } else if (beat.k === "win" && k > 0.06) tag = "win";
  const here: P = k < 0.5 ? beat.from : beat.to;
  const learn = Math.floor(u * 6);
  return { x, y, tag, t, fx, here, u, exit: Math.floor(clock / 200) % 4, key: [x, y, tag, t, learn, Math.floor(clock / 200) % 4].join() };
}
export type WalkFrame = ReturnType<typeof walkFrame>;

export function drawWalk(kit: Kit, c: CanvasRenderingContext2D, walk: Walk, f: WalkFrame, clock: number) {
  const { w, h, grid, seen, trod, retrod, exit } = walk;
  const T = kit.tiles;
  const knows = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && seen[y * w + x] <= f.u;
  const near = (x: number, y: number) => Math.abs(x - f.here[0]) + Math.abs(y - f.here[1]) <= 1;
  const isWall = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h || (knows(x, y) && grid[y][x] === 1);
  const exitTile = exitFrame(kit, clock);

  c.clearRect(0, 0, w * 16, h * 16);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const X = x * 16;
      const Y = y * 16;
      if (!knows(x, y)) {
        c.fillStyle = SPECK;
        c.fillRect(X + 7, Y + 7, 2, 2);
        continue;
      }
      const real = near(x, y);
      if (x === exit[0] && y === exit[1]) tile(kit, c, exitTile, X, Y);
      else if (grid[y][x] === 1) {
        const m = wallMask(isWall(x, y - 1), isWall(x + 1, y), isWall(x, y + 1), isWall(x - 1, y));
        tile(kit, c, real ? T.wall[m] : T.blueprint.wall[m], X, Y);
      } else {
        const v = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        tile(kit, c, real ? floorAt(kit, x, y) : T.blueprint.floor[v % 7 === 0 ? 1 : 0], X, Y);
      }
      const age = f.u - seen[y * w + x];
      if (!real && age < LEARN_SPAN) {
        c.fillStyle = `rgba(${LEARN}, ${(0.5 * Math.ceil((1 - age / LEARN_SPAN) * 3)) / 3})`;
        c.fillRect(X, Y, 16, 16);
      }
    }

  for (let i = 0; i < trod.length; i++) {
    if (trod[i] > f.u) continue;
    spr(kit, c, retrod[i] <= f.u ? "trail_2" : "trail_1", 0, (i % w) * 16 + 6, Math.floor(i / w) * 16 + 6);
  }
  spr(kit, c, f.tag, f.t, f.x, f.y);
  if (f.fx) spr(kit, c, f.fx, f.t, f.x, f.y - 13);
}
