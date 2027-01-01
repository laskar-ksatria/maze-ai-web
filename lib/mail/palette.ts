/** Warna dan kuas dasar kit Pos untuk canvas. Dipisah dari art.ts karena meteran juga memakainya. */
// Canvas tidak bisa memakai token Tailwind; ini warna yang sama dengan kit Pos di globals.css.
export const K = {
  ink: "#23202e",
  paper: "#fffaf0",
  butter: "#ffe7a8",
  ice: "#d8ecff",
  blush: "#ffd9e0",
  crease: "#c9bfa8",
  red: "#e5483f",
  redHi: "#ff7a6b",
  redLo: "#a82d2b",
  blue: "#2f5fc2",
  gold: "#ffc53d",
  goldLo: "#d9921b",
  green: "#3f9a6a",
  greenHi: "#5fbf8a",
  greenLo: "#2f7a52",
  pit: "#1d3b2c",
  kraft: "#c98a4e",
  kraftHi: "#e0a768",
  tape: "#e8c98f",
  wood: "#a8743f",
  woodHi: "#d9a066",
  woodLo: "#8f5f32",
  oak: "#6e4526",
  oakHi: "#8a5a32",
  base: "#5a3a1f",
  hole: "#3a2614",
  steel: "#9aa3b2",
  steelHi: "#dfe5ee",
  steelLo: "#6b7080",
  iron: "#5e6676",
  coal: "#3a404c",
  belt: "#34313f",
  tread: "#4a4656",
  led: "#120f18",
  lampRed: "#ff5d4d",
  lampGreen: "#5df08c",
} as const;

export const PAPERS = [K.paper, K.butter, K.ice, K.blush] as const;

export function box(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
