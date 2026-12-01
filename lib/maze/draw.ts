import { exitFrame, floorAt, spr, tile, wallMask, type Kit } from "@/lib/kit/kit";
import { DIRS, H, START, W, type MazeSim } from "@/lib/maze/sim";

// Warna palet kit untuk efek generate (canvas tidak bisa memakai token Tailwind).
const TRAIL = "#c2553f"; // rust, garis jalur DFS yang sedang digali (kontras di atas lantai pasir)
const DIGGER = "#ffb627"; // amber, kepala penggali
const FLASH_RGB = "76, 201, 240"; // sky, jalan pintas baru
const FLASH_MS = 520;
const DROP_PX = 40;
const SCAN_RGB = "255, 182, 39"; // amber, sapuan saat menunggu backend
const SCAN_MS_PER_COL = 55;

let reduceMq: MediaQueryList | null = null;
const prefersReduced = () => (reduceMq ??= window.matchMedia("(prefers-reduced-motion: reduce)")).matches;

export const FX_OF: Record<string, string | undefined> = {
  confused: "fx_question",
  remember: "fx_remember",
};

/** Dunia (head=false) atau peta di kepala AI (head=true, gaya blueprint + kabut). */
export function drawMaze(kit: Kit, c: CanvasRenderingContext2D, sim: MazeSim, head: boolean, clock: number) {
  const g = sim.grid;
  const T = kit.tiles;
  const kn = (x: number, y: number) => !head || sim.known.has(y * W + x);
  const wallAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= W || y >= H ? true : g[y][x] === 1 && kn(x, y);
  const ex = exitFrame(kit, clock);

  c.clearRect(0, 0, W * 16, H * 16);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = x * 16;
      const py = y * 16;
      if (!kn(x, y)) {
        tile(kit, c, T.fog.solid, px, py);
        continue;
      }
      const v = g[y][x];
      if (v === 1) {
        const m = wallMask(wallAt(x, y - 1), wallAt(x + 1, y), wallAt(x, y + 1), wallAt(x - 1, y));
        tile(kit, c, head ? T.blueprint.wall[m] : T.wall[m], px, py);
      } else if (v === 3) {
        tile(kit, c, ex, px, py);
      } else {
        const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        tile(kit, c, head ? T.blueprint.floor[h % 7 === 0 ? 1 : 0] : floorAt(kit, x, y), px, py);
      }
    }
  }

  if (head) {
    const edges: ["N" | "E" | "S" | "W", number, number][] = [
      ["N", 0, -1],
      ["E", 1, 0],
      ["S", 0, 1],
      ["W", -1, 0],
    ];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!kn(x, y)) continue;
        for (const [d, a, b] of edges) {
          const X = x + a;
          const Y = y + b;
          if (X >= 0 && Y >= 0 && X < W && Y < H && !kn(X, Y)) tile(kit, c, T.fog.edge[d], x * 16, y * 16);
        }
      }
    }
  }

  if (sim.status === "loading") {
    if (!head) drawScan(c, clock);
    return;
  }
  if (sim.status === "empty" || sim.status === "error") return;
  if (sim.status === "generating") {
    if (!head) drawCarving(kit, c, sim, clock);
    return;
  }

  const tr = "trail_" + Math.min(3, sim.attempt);
  for (const [x, y] of sim.trail) spr(kit, c, tr, 0, x * 16 + 6, y * 16 + 6);

  const e = sim.current();
  const t = sim.eT;
  let rx = sim.pos[0] * 16;
  let ry = sim.pos[1] * 16;
  let tag = "idle";
  let tt = clock;
  let once = false;
  let fx: string | null = null;
  let imp: [number, number] | null = null;

  if (e.type === "move") {
    const k = Math.min(1, t / e.dur);
    rx = (e.from[0] + (e.to[0] - e.from[0]) * k) * 16;
    ry = (e.from[1] + (e.to[1] - e.from[1]) * k) * 16;
    tag = "walk_" + e.dir;
    tt = sim.simT;
  } else if (e.type === "bump") {
    const d = DIRS[e.dir];
    const o = t < 120 ? 2 : 1;
    tag = "bump";
    tt = t;
    once = true;
    imp = [sim.pos[0] * 16 + d[0] * 10, sim.pos[1] * 16 + d[1] * 10];
    rx -= d[0] * o;
    ry -= d[1] * o;
  } else if (e.type === "confused") {
    tag = "confused";
    tt = t;
    fx = "fx_question";
  } else if (e.type === "remember") {
    tag = "remember";
    tt = t;
    fx = "fx_remember";
  } else if (e.type === "win") {
    tag = "win";
    tt = t % 600;
    once = true;
  }
  spr(kit, c, tag, tt, rx, ry, 1, once);
  if (fx) spr(kit, c, fx, t, rx, ry - 13);
  if (imp) spr(kit, c, "impact", t, imp[0], imp[1], 1, true);
}

/** Proses generate: jalur DFS yang sedang digali, kepala penggali, kilatan jalan pintas, robot mendarat. */
function drawCarving(kit: Kit, c: CanvasRenderingContext2D, sim: MazeSim, clock: number) {
  const g = sim.gen;
  if (!g) return;

  // garis 4px lewat tengah sel: memanjang saat menggali, memendek saat mundur
  c.fillStyle = TRAIL;
  for (let i = 0; i < g.stack.length; i++) {
    const [x, y] = g.stack[i].cell;
    const [px, py] = g.stack[i - 1]?.cell ?? [x, y];
    c.fillRect(Math.min(px, x) * 16 + 6, Math.min(py, y) * 16 + 6, Math.abs(px - x) * 16 + 4, Math.abs(py - y) * 16 + 4);
  }

  for (const f of g.flashes) {
    const age = g.t - f.t;
    if (age >= FLASH_MS) continue;
    c.fillStyle = `rgba(${FLASH_RGB}, ${0.75 * (1 - age / FLASH_MS)})`;
    c.fillRect(f.cell[0] * 16, f.cell[1] * 16, 16, 16);
  }

  if (g.head) {
    const [x, y] = g.head;
    c.strokeStyle = DIGGER;
    c.lineWidth = 2;
    c.strokeRect(x * 16 + 1, y * 16 + 1, 14, 14);
    c.fillStyle = DIGGER;
    c.fillRect(x * 16 + 6, y * 16 + 6, 4, 4);
  }

  // robot jatuh dari atas ke titik start (dipercepat seperti gravitasi)
  const s = sim.genStep();
  if (s?.k === "drop") {
    const k = Math.min(1, g.opT / s.dur);
    spr(kit, c, "idle", clock, START[0] * 16, START[1] * 16 - (1 - k * k) * DROP_PX);
  }
}

/** Menunggu backend: pita terang menyapu batuan dari kiri ke kanan, seperti pemindai. */
function drawScan(c: CanvasRenderingContext2D, clock: number) {
  if (prefersReduced()) return;
  const col = (Math.floor(clock / SCAN_MS_PER_COL) % (W + 8)) - 4;
  for (let i = 0; i < 4; i++) {
    const x = col - i;
    if (x < 0 || x >= W) continue;
    c.fillStyle = `rgba(${SCAN_RGB}, ${0.34 - i * 0.08})`;
    c.fillRect(x * 16, 0, 16, H * 16);
  }
}
