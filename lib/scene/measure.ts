/** Menyelaraskan canvas diorama footer dengan elemen DOM di atasnya (robot, teks, garis tanah). */
import type { Stage } from "@/lib/scene/diorama";

type Rect = [x0: number, y0: number, x1: number, y1: number];

/**
 * Ukur panggung dari atribut data di dalam `box`: [data-ground] tanah, [data-bot] robot, [data-copy]
 * teks. Hasilnya piksel dunia; `s` = CSS px per piksel dunia (--s di globals.css).
 */
export function measureStage(box: HTMLElement): { stage: Stage; s: number } {
  const s = parseFloat(getComputedStyle(box).getPropertyValue("--s")) || 2;
  const b = box.getBoundingClientRect();
  const rects = (sel: string) =>
    Array.from(box.querySelectorAll(sel), (el): Rect => {
      const r = el.getBoundingClientRect();
      return [(r.left - b.left) / s, (r.top - b.top) / s, (r.right - b.left) / s, (r.bottom - b.top) / s];
    });
  const mid = ([x0, , x1]: Rect) => Math.round((x0 + x1) / 2);
  const copy = rects("[data-copy]");
  return {
    s,
    stage: {
      w: Math.ceil(b.width / s),
      h: Math.ceil(b.height / s),
      cx: Math.round(b.width / 2 / s),
      gy: Math.round(rects("[data-ground]")[0][1]),
      top: copy[0][3] + 4,
      maze: mid(rects('[data-bot="maze"]')[0]),
      farm: mid(rects('[data-bot="farm"]')[0]),
      covered: copy,
    },
  };
}

export function sizeCanvas(cv: HTMLCanvasElement, { w, h }: Stage, s: number) {
  cv.width = w;
  cv.height = h;
  cv.style.width = `${w * s}px`;
  cv.style.height = `${h * s}px`;
}
