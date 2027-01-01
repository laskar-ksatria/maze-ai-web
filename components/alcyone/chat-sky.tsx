"use client";

import { useEffect, useRef } from "react";
import { bayer, h2 } from "@/lib/farm/noise";
import { useReducedMotion } from "@/lib/hooks";
import { onTick } from "@/lib/kit/ticker";
import { getChat } from "@/lib/alcyone/chat";
import { paintCluster, placeCluster, type ClusterStar } from "@/lib/alcyone/pleiades";

/** CSS px per piksel langit */
const P = 4;
/** satu ketukan kerlip, ms */
const BEAT = 150;
const RAMP = [[13, 15, 20], [15, 19, 34], [16, 23, 49], [18, 28, 64], [24, 37, 82]] as const;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Langit malam di belakang jendela chat, dengan gugus Pleiades di [data-cluster]. Bintang Alcyone, yang paling
 * terang, menyala kuning selama robotnya menjawab.
 */
export function ChatSky() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    const section = cv?.parentElement;
    const cluster = section?.querySelector<HTMLElement>("[data-cluster]");
    if (!cv || !ctx || !section || !cluster) return;
    const tag = cluster.querySelector<HTMLElement>("[data-tag]");
    const chat = getChat();
    const back = document.createElement("canvas");
    let stars: ClusterStar[] = [];
    let beat = 0;
    let busy = false;

    const paint = () => {
      ctx.drawImage(back, 0, 0);
      paintCluster(ctx, stars, beat, busy, reduce);
    };
    const layout = () => {
      const w = Math.ceil(section.clientWidth / P);
      const h = Math.ceil(section.clientHeight / P);
      if (!w || !h) return;
      const s = section.getBoundingClientRect();
      const c = cluster.getBoundingClientRect();
      const [x0, y0, cw, ch] = [(c.left - s.left) / P, (c.top - s.top) / P, c.width / P, c.height / P];
      const [cx, cy] = [x0 + cw / 2, y0 + ch / 2];
      stars = placeCluster(cx, cy, cw, ch);
      if (tag) {
        tag.style.transform = `translate(calc(${stars[0].x * P + P / 2 - x0 * P}px - 50%), ${stars[0].y * P + 44 - y0 * P}px)`;
        tag.style.opacity = "1";
      }

      // dua sumber cahaya: gugusnya, dan pita biru di tengah halaman
      cv.width = back.width = w;
      cv.height = back.height = h;
      cv.style.width = `${w * P}px`;
      cv.style.height = `${h * P}px`;
      const g = back.getContext("2d")!;
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const v = y / h;
        const band = Math.min(smooth(Math.min(1, v / 0.4)), smooth(Math.min(1, (1 - v) / 0.35))) * 2.6;
        for (let x = 0; x < w; x++) {
          const dx = (x - cx) / (cw * 0.42);
          const dy = (y - cy) / (ch * 0.46);
          const light = Math.min(4, band + 2.1 * Math.exp(-(dx * dx + dy * dy) * 1.6));
          img.data.set(RAMP[Math.min(4, Math.floor(light + bayer(x, y)))], (y * w + x) * 4);
          img.data[(y * w + x) * 4 + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      // bintang kecil hanya di tempat tanpa teks: sekitar gugus dan di sebelah jendelanya
      const win = section.querySelector("[data-window]")?.getBoundingClientRect();
      const top = win ? (win.top - s.top) / P : y0 + ch;
      for (let y = 2; y < h - 2; y++)
        for (let x = 2; x < w - 2; x++) {
          const n = h2(5, x, y);
          if (n > 0.0022 || !(y > top || (x > x0 && y < y0 + ch))) continue;
          g.fillStyle = n < 0.0005 ? "#8d9ad0" : "#4a5688";
          g.fillRect(x, y, 1, 1);
        }
      paint();
    };

    let unsub: (() => void) | null = null;
    let rest = 0;
    const tick = (dt: number) => {
      rest += dt;
      if (rest < BEAT) return;
      rest %= BEAT;
      beat++;
      paint();
    };
    const off = chat.subscribe(() => {
      const now = chat.state.busy.v2 || chat.state.busy.v1;
      if (now === busy) return;
      busy = now;
      paint();
    });
    const io = new IntersectionObserver(([entry]) => {
      if (reduce) return;
      if (entry.isIntersecting) unsub ??= onTick(tick);
      else {
        unsub?.();
        unsub = null;
      }
    });
    const ro = new ResizeObserver(layout);
    ro.observe(section);
    io.observe(section);
    return () => {
      off();
      io.disconnect();
      ro.disconnect();
      unsub?.();
    };
  }, [reduce]);

  return <canvas ref={ref} aria-hidden className="pixelated pointer-events-none absolute top-0 left-0 block" />;
}
