/** Gugus bintang Pleiades. Yang paling terang bernama Alcyone. Dipakai langit halaman chat dan langit landing. */

/** [asensio rekta, deklinasi, magnitudo]; indeks 0 = Alcyone */
const STARS = [
  [56.871, 24.105, 2.9], [57.291, 24.053, 3.6], [56.219, 24.113, 3.7], [56.457, 24.368, 3.9], [56.582, 23.948, 4.2],
  [56.302, 24.467, 4.3], [57.297, 24.137, 5.1], [56.201, 24.29, 5.5], [56.477, 24.555, 5.8],
] as const;

export type ClusterStar = { x: number; y: number; mag: number };

/** Letak tiap bintang di kotak w×h yang berpusat di (cx, cy), dalam piksel bulat. */
export function placeCluster(cx: number, cy: number, w: number, h: number): ClusterStar[] {
  const k = Math.min((w - 22) / 1, (h - 14) / 0.61);
  return STARS.map(([ra, de, mag]) => ({ x: Math.round(cx - (ra - 56.75) * 0.913 * k), y: Math.round(cy - (de - 24.25) * k), mag }));
}

/** Bintang berbentuk tambah: inti penuh, lalu lengan yang memudar. */
function star(c: CanvasRenderingContext2D, x: number, y: number, core: number, arm: number, color: string, soft: string) {
  const base = c.globalAlpha;
  c.fillStyle = soft;
  for (let r = 1; r <= arm; r++) {
    c.globalAlpha = base * (1 - r / (arm + 1.5));
    const o = core + r;
    c.fillRect(x - o, y, 1, 1);
    c.fillRect(x + o, y, 1, 1);
    c.fillRect(x, y - o, 1, 1);
    c.fillRect(x, y + o, 1, 1);
  }
  c.globalAlpha = base;
  c.fillStyle = color;
  c.fillRect(x - core, y, core * 2 + 1, 1);
  c.fillRect(x, y - core, 1, core * 2 + 1);
  if (core > 0) c.fillRect(x - core + 1, y - core + 1, core * 2 - 1, core * 2 - 1);
}

/** `beat` = ketukan 150 ms untuk kerlipnya; `busy` = Alcyone sedang menjawab, bintangnya menyala kuning. */
export function paintCluster(c: CanvasRenderingContext2D, stars: readonly ClusterStar[], beat: number, busy = false, still = false) {
  stars.forEach(({ x, y, mag }, i) => {
    if (i === 0) {
      const arm = busy ? (still ? 7 : [4, 5, 7, 8, 7, 5][beat % 6]) : 4;
      return star(c, x, y, 2, arm, "#ffffff", busy ? "#ffd08a" : "#a9c4ff");
    }
    const dim = !still && (beat + i * 5) % 23 < 2;
    if (mag < 4.4) star(c, x, y, 1, dim ? 1 : 2, "#e6eeff", "#7f9be6");
    else star(c, x, y, 0, dim ? 0 : 1, "#c3d2ff", "#6a83c9");
  });
}
