/**
 * Peta kebun 24×15. Tata letaknya tetap dan sama persis dengan backend (docs/farmai-requirement.md
 * bagian 5.2), jadi disimpan di sini untuk digambar sebelum snapshot pertama datang.
 */
export const COLS = 24;
export const ROWS = 15;
/** kapasitas robot: siraman, pakan, hasil panen */
export const TANK = 6;
export const FEED = 3;
export const BAG = 6;
/** Satu hari kebun = 4 menit. Jam dimulai 40 detik setelah tengah malam-kebun. */
export const DAY_MS = 240_000;
export const DAY_OFFSET = 40_000;
/** Seed tekstur rumput, bunga, dan pohon. */
export const DEFAULT_SEED = 3;

export type Pt = [number, number];
export type Tile =
  | "grass"
  | "path"
  | "fence"
  | "trough"
  | "water"
  | "well"
  | "barn"
  | "door"
  | "tree"
  | "house"
  | "hdoor"
  | "lamp"
  | "hay"
  | "scare"
  | "soil";
export type Dir = "up" | "down" | "left" | "right";
export type Edges = { n: boolean; s: boolean; w: boolean; e: boolean };
export type CropType = "corn" | "wheat";

export const TREES: Pt[] = [
  [13, 1], [15, 2], [17, 1], [19, 2], [21, 1], [23, 2], [23, 6],
  [23, 13], [0, 12], [3, 13], [6, 12], [9, 13], [14, 14], [20, 14],
];
export const LAMPS: Pt[] = [[7, 3], [12, 3], [11, 11], [23, 10]];
export const HAYS: Pt[] = [[5, 1], [6, 1]];
export const SCARECROW: Pt = [0, 6];
export const TROUGHS: Pt[] = [[14, 5], [20, 5]];
export const PENS: Record<"chicken" | "cow", [number, number, number, number]> = { chicken: [13, 6, 15, 8], cow: [19, 6, 21, 8] };
export const penAt = (x: number, y: number): "chicken" | "cow" | null =>
  x >= 13 && x <= 15 && y >= 6 && y <= 8 ? "chicken" : x >= 19 && x <= 21 && y >= 6 && y <= 8 ? "cow" : null;

/** Bedeng: dua baris [atas, bawah], x = 2..9. */
export const BEDS: [number, number, CropType][] = [
  [5, 6, "corn"],
  [8, 9, "wheat"],
];

function makeLayout(): Tile[][] {
  const b: Tile[][] = Array.from({ length: ROWS }, () => Array<Tile>(COLS).fill("grass"));
  const fill = (x0: number, y0: number, x1: number, y1: number, t: Tile) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b[y][x] = t;
  };
  fill(1, 4, 22, 4, "path");
  fill(1, 7, 10, 7, "path");
  fill(1, 10, 22, 10, "path");
  fill(1, 4, 1, 10, "path");
  fill(10, 4, 10, 10, "path");
  fill(1, 1, 4, 3, "barn");
  b[3][2] = "door";
  b[2][6] = "well";
  fill(8, 1, 11, 3, "house");
  b[3][9] = "hdoor";
  for (const [x, y] of LAMPS) b[y][x] = "lamp";
  for (const [x, y] of HAYS) b[y][x] = "hay";
  b[SCARECROW[1]][SCARECROW[0]] = "scare";
  const fence = (x0: number, y0: number, x1: number, y1: number) => {
    for (let x = x0; x <= x1; x++) {
      b[y0][x] = "fence";
      b[y1][x] = "fence";
    }
    for (let y = y0; y <= y1; y++) {
      b[y][x0] = "fence";
      b[y][x1] = "fence";
    }
  };
  fence(12, 5, 16, 9);
  fence(18, 5, 22, 9);
  for (const [x, y] of TROUGHS) b[y][x] = "trough";
  fill(12, 11, 22, 13, "water");
  for (const [x, y] of [[12, 11], [22, 11], [12, 13], [22, 13]] as Pt[]) b[y][x] = "grass";
  for (const [x, y] of TREES) b[y][x] = "tree";
  for (const [a, c] of BEDS) for (const y of [a, c]) for (let x = 2; x <= 9; x++) b[y][x] = "soil";
  return b;
}

const LAYOUT: readonly (readonly Tile[])[] = makeLayout();
export const tileAt = (x: number, y: number): Tile =>
  x < 0 || y < 0 || x >= COLS || y >= ROWS ? "grass" : LAYOUT[y][x];
