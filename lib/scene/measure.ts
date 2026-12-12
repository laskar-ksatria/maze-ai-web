/** Menyelaraskan canvas diorama dengan elemen DOM di atasnya (robot, teks, tombol, garis tanah). */
import type { Stage } from "@/lib/scene/diorama";

type Rect = [x0: number, y0: number, x1: number, y1: number];

/**
 * Ukur panggung dari atribut data di `layer`: [data-ground] tanah, [data-bot] robot, [data-copy]
 * teks atas, [data-blurb] teks proyek, [data-cover] elemen lain yang menutupi dunia. Hasilnya
 * piksel dunia; `s` = CSS px per piksel dunia (--s di globals.css).
 */
export function measureStage(box: HTMLElement, layer: ParentNode = box): { stage: Stage; s: number } {
  const s = parseFloat(getComputedStyle(box).getPropertyValue("--s")) || 2;
  const b = box.getBoundingClientRect();
  const rects = (sel: string) =>
    Array.from(layer.querySelectorAll(sel), (el): Rect => {
      const r = el.getBoundingClientRect();
      return [(r.left - b.left) / s, (r.top - b.top) / s, (r.right - b.left) / s, (r.bottom - b.top) / s];
    });
  const mid = ([x0, , x1]: Rect) => Math.round((x0 + x1) / 2);

  const cx = Math.round(b.width / 2 / s);
  const copy = rects("[data-copy]");
  const blurbs = rects("[data-blurb]");
  // layar lebar: teks proyek di samping cakram; layar sempit: di atasnya, jadi cakram mulai di bawahnya
  const above = blurbs.length && blurbs[0][2] > cx - 34 ? blurbs : copy;
  return {
    s,
    stage: {
      w: Math.ceil(b.width / s),
      h: Math.ceil(b.height / s),
      cx,
      gy: Math.round(rects("[data-ground]")[0][1]),
      top: above[0][3] + 4,
      maze: mid(rects('[data-bot="maze"]')[0]),
      farm: mid(rects('[data-bot="farm"]')[0]),
      covered: [...copy, ...blurbs, ...rects("[data-cover]")],
    },
  };
}

export function sizeCanvas(cv: HTMLCanvasElement, { w, h }: Stage, s: number) {
  cv.width = w;
  cv.height = h;
  cv.style.width = `${w * s}px`;
  cv.style.height = `${h * s}px`;
}
