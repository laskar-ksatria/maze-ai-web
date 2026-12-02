/** Penggalian labirin: generator lokal untuk latar hero, dan pemutar ulang untuk grid dari backend. */

export type P = [number, number];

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

/** Seed stabil dari string (mis. game_id), supaya urutan galian sama setiap diputar. */
export function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Langkah penggalian, direkam supaya proses generate bisa diputar di canvas. */
export type CarveOp = { k: "dig"; cell: P; wall?: P } | { k: "back" } | { k: "cut"; cell: P };

const STEPS: P[] = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
];

/** DFS carving + beberapa jalan pintas (latar hero). `ops` (opsional) merekam tiap langkah. */
export function carveMaze(seed: number, w: number, h: number, shortcuts = 7, ops?: CarveOp[]) {
  const r = rng(seed * 9973 + 1);
  const g = Array.from({ length: h }, () => Array<number>(w).fill(1));
  const st: P[] = [[1, 1]];
  g[1][1] = 0;
  ops?.push({ k: "dig", cell: [1, 1] });
  while (st.length) {
    const [x, y] = st[st.length - 1];
    const n = STEPS.map(([a, b]) => [x + a, y + b, a, b]).filter(
      ([X, Y]) => X > 0 && Y > 0 && X < w - 1 && Y < h - 1 && g[Y][X] === 1,
    );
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
  return g;
}

/**
 * Urutan galian untuk grid yang sudah jadi (dari backend, 0 jalan / 1 dinding).
 * Backend memakai recursive backtracker 2 sel dari titik start, jadi DFS yang sama
 * di atas grid final menghasilkan penggalian yang terlihat alami. Sel terbuka yang
 * tidak terjangkau pola itu (kalau suatu saat ada jalan pintas) muncul sebagai kilatan.
 */
export function replayCarve(grid: number[][], start: P, seed: number): CarveOp[] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const r = rng(seed);
  const open = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && grid[y][x] !== 1;
  const seen = new Uint8Array(w * h);
  const ops: CarveOp[] = [{ k: "dig", cell: start }];
  seen[start[1] * w + start[0]] = 1;
  const st: P[] = [start];
  while (st.length) {
    const [x, y] = st[st.length - 1];
    const n = STEPS.map(([a, b]) => [x + a / 2, y + b / 2, x + a, y + b]).filter(
      ([mx, my, nx, ny]) => open(mx, my) && open(nx, ny) && !seen[my * w + mx] && !seen[ny * w + nx],
    );
    if (!n.length) {
      st.pop();
      ops.push({ k: "back" });
      continue;
    }
    const [mx, my, nx, ny] = n[Math.floor(r() * n.length)];
    seen[my * w + mx] = 1;
    seen[ny * w + nx] = 1;
    st.push([nx, ny]);
    ops.push({ k: "dig", cell: [nx, ny], wall: [mx, my] });
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (open(x, y) && !seen[y * w + x]) ops.push({ k: "cut", cell: [x, y] });
  }
  return ops;
}
