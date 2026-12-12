/** Cakrawala kebun untuk section Farm: bukit, rumput, dan ladang yang tumbuh seiring gulir. */
import { P as FARM, ctx2d, getArt } from "@/lib/farm/art";
import { makeTree } from "@/lib/farm/draw";
import { dither, h2, vn } from "@/lib/farm/noise";
import { clamp, mix, paint, rgb } from "@/lib/scene/sky";

export const FIELD_H = 58;
/** tinggi tanah di bawah garis rumput */
const SOIL = 11;

const ICE = rgb(FARM.i);

/** Latar diam: dua punggung bukit, pohon, gudang, rumput, dan lapisan tanah. */
export function paintField(w: number) {
  const gy = FIELD_H - SOIL;
  const green = rgb(FARM.G);
  const far = mix(green, ICE, 0.58);
  const near = mix(green, ICE, 0.28);
  const top = mix(rgb(FARM.h), ICE, 0.3);
  const c = paint(w, FIELD_H, (x, y) => {
    if (y < gy) {
      const up = gy - y;
      const a = 8 + vn(21, x / 34, 2.5) * 15;
      if (up <= a) return a - up < 2 + dither(x, y) * 2 ? top : near;
      return up <= 15 + vn(27, x / 52, 5.5) * 26 ? far : null;
    }
    const d = y - gy;
    const blade = 3 + Math.floor(vn(13, x / 2.6, 2) * 4);
    if (d < blade) return rgb(d === 0 ? (h2(4, x, 1) > 0.35 ? FARM.h : FARM.G) : d === blade - 1 ? FARM.q : d < 3 ? FARM.G : FARM.v);
    const t = d / 14 + dither(x, y) * 0.3;
    return rgb(t < 0.5 ? FARM.l : FARM.s);
  });
  const x = ctx2d(c);
  const A = getArt();
  const tree = (px: number, seed: number) => x.drawImage(makeTree(seed, 3), Math.round(px), gy - 29);
  tree(w * 0.045, 402);
  if (w > 200) tree(w * 0.045 + 22, 811);
  if (w > 260) x.drawImage(A.house, Math.round(w * 0.3), gy - 46);
  x.drawImage(A.barn, Math.round(w * 0.96) - 64, gy - 46);
  if (w > 260) tree(w * 0.96 - 94, 77);
  return c;
}

/** `grown` 0..1: ladang tumbuh bergelombang dari kiri ke kanan. */
export function drawField(c: CanvasRenderingContext2D, back: HTMLCanvasElement, w: number, grown: number, clock: number) {
  const gy = FIELD_H - SOIL;
  const A = getArt();
  c.clearRect(0, 0, w, FIELD_H);
  c.drawImage(back, 0, 0);
  for (let x = 4, i = 0; x < w; x += 15, i++) {
    const stage = Math.floor(clamp((grown * 1.7 - (x / w) * 0.7) * 4.2, 0, 3.99));
    const kind = i % 9 < 4 ? "wheat" : "corn";
    const art = A.crops[stage === 0 ? "seed" : `${kind}${stage}`];
    c.drawImage(art.img[Math.floor(clock / 640 + x * 0.07) % 2], x, gy - 21);
  }
}
