"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useCanvasTicker } from "@/components/farm/farm-canvas";
import { onTick } from "@/lib/kit/ticker";
import { useFarm } from "@/lib/hooks";
import { ctx2d, mkc } from "@/lib/farm/art";
import { WORLD_H, WORLD_W, drawJobIcon, drawWorld } from "@/lib/farm/draw";
import { BAG, FEED, TANK, getFarm, type Job } from "@/lib/farm/sim";

/** Simulasi hanya berjalan selama section #farm dekat layar. Tidak merender apa pun. */
export function FarmDriver() {
  useEffect(() => {
    const el = document.getElementById("farm");
    if (!el) return;
    const farm = getFarm();
    let unsub: (() => void) | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !unsub) unsub = onTick((dt) => farm.advance(dt), { pre: true });
        else if (!entry.isIntersecting && unsub) {
          unsub();
          unsub = null;
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      unsub?.();
    };
  }, []);
  return null;
}

// bubble-9: bingkai 16px di tiap sisi
const FRAME = 16;
// jarak bebas di atas panel dan di bawah peta saat "satu layar"
const MARGIN = 32;

/**
 * Peta kebun selebar layar, seperti di blueprint. Skala dipilih supaya panel kontrol di atasnya
 * (#farm-demo) + judul + peta muat dalam satu layar. Bila skala piksel perangkat mendekati
 * bilangan bulat, dibulatkan ke bawah supaya semua piksel sama besar (tanpa blur).
 * Dunia digambar 384×240 lalu diperbesar.
 */
export function FarmWorld() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const buffer = useRef<HTMLCanvasElement | null>(null);
  const { paused } = useFarm();

  useLayoutEffect(() => {
    const el = wrap.current;
    const cv = canvas.current;
    const panel = document.getElementById("farm-demo");
    if (!el || !cv || !panel) return;
    let viewH = -1;
    let viewW = -1;
    const fit = () => {
      // bar alamat browser mobile naik-turun saat scroll: abaikan perubahan tinggi kecil
      if (window.innerWidth !== viewW || Math.abs(window.innerHeight - viewH) >= 120) {
        viewW = window.innerWidth;
        viewH = window.innerHeight;
      }
      // tinggi semua yang ada di atas peta (panel kontrol, jarak, judul, bingkai atas);
      // tidak bergantung pada ukuran peta, jadi aman diukur sebelum mengubahnya
      const above = cv.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      const dpr = window.devicePixelRatio || 1;
      const aw = Math.max(160, el.clientWidth - FRAME * 2);
      const ah = Math.max(160, viewH - above - FRAME - MARGIN);
      let sd = Math.min(aw / WORLD_W, ah / WORLD_H) * dpr;
      const fl = Math.floor(sd);
      if (fl >= 1 && fl >= sd * 0.86) sd = fl;
      const w = Math.round(WORLD_W * sd);
      const h = Math.round(WORLD_H * sd);
      if (cv.width !== w) cv.width = w;
      if (cv.height !== h) cv.height = h;
      el.style.setProperty("--map-w", `${w / dpr}px`);
    };
    fit();
    // lebar kontainer, atau tinggi panel kontrol (mis. baris status membungkus) berubah
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(panel);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  useCanvasTicker(canvas, (ctx, clock) => {
    buffer.current ??= mkc(WORLD_W, WORLD_H);
    drawWorld(ctx2d(buffer.current), getFarm(), clock);
    ctx.drawImage(buffer.current, 0, 0, ctx.canvas.width, ctx.canvas.height);
  });

  return (
    <div ref={wrap} className="w-full">
      {/* lebar = peta + bingkai; sebelum diukur, selebar kontainer */}
      <figure className="mx-auto flex w-[calc(var(--map-w,calc(100%_-_2rem))_+_2rem)] max-w-full flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm text-sand">Real world</span>
          <span className="text-sm text-muted-foreground">
            day and night<span className="hidden sm:inline"> · crisp pixels</span>
          </span>
        </figcaption>
        <div data-crt className="bubble-9 relative">
          <canvas
            ref={canvas}
            width={WORLD_W}
            height={WORLD_H}
            role="img"
            aria-label="The farm: a little robot farmer waters, sows, harvests and feeds the animals"
            className="pixelated block h-auto w-full bg-ink"
          />
          {paused && (
            <span className="absolute top-2 left-2 bg-ink/85 px-2 py-1 font-pixel text-xs text-amber">paused</span>
          )}
        </div>
      </figure>
    </div>
  );
}

const JOB_BAR: Record<Job, string> = {
  water: "bg-sky",
  sow: "bg-rust",
  harvest: "bg-butter",
  feed: "bg-amber",
  fish: "bg-amber",
};

function JobIcon({ job }: { job: Job }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) drawJobIcon(c, job);
  }, [job]);
  return <canvas ref={ref} width={8} height={8} aria-hidden className="pixelated block size-4" />;
}

function Resource({ label, value, max, fill }: { label: string; value: number; max: number; fill: string }) {
  return (
    <div className="flex items-center gap-3">
      <dt className="w-16 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-3">
        <span aria-hidden className="flex gap-1">
          {Array.from({ length: max }, (_, i) => (
            <i key={i} className={cn("h-3.5 w-4 border-2 border-ink", i < value ? fill : "bg-panel-2")} />
          ))}
        </span>
        <span className="text-sm text-sand tabular-nums">
          {value}/{max}
        </span>
      </dd>
    </div>
  );
}

function NowCard() {
  const f = useFarm();
  const c = f.counts;
  return (
    <section aria-labelledby="farm-now" className="flex flex-col gap-4 border-2 border-wall bg-panel p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <h3 id="farm-now" className="font-pixel text-xs text-muted-foreground">
          now
        </h3>
        {/* 2 baris dicadangkan supaya kartu tidak naik-turun */}
        <p className={cn("min-h-[2lh] font-pixel text-base leading-snug text-pretty", f.now.sleeping ? "text-sky" : "text-sand")}>
          {f.now.title}
        </p>
        <p className="min-h-[2lh] text-sm leading-relaxed text-pretty text-muted-foreground">{f.now.detail}</p>
      </div>
      <dl className="flex flex-col gap-2.5">
        <Resource label="Water" value={f.water} max={TANK} fill="bg-sky" />
        <Resource label="Feed" value={f.feed} max={FEED} fill="bg-amber" />
        <Resource label="Basket" value={f.basket} max={BAG} fill="bg-coral" />
      </dl>
      <p className="border-t border-wall pt-3 text-sm text-muted-foreground tabular-nums">
        watered <span className="text-sand">{c.watered}</span> · harvested <span className="text-sand">{c.harvested}</span> ·
        sown <span className="text-sand">{c.sown}</span> · fed <span className="text-sand">{c.fed}</span>
      </p>
    </section>
  );
}

function QueueCard() {
  const f = useFarm();
  return (
    <section aria-labelledby="farm-queue" className="flex flex-col border-2 border-wall bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-3">
        <h3 id="farm-queue" className="font-pixel text-xs text-muted-foreground">
          needs queue
        </h3>
        <span className="text-xs text-muted-foreground">score = seconds waiting × weight</span>
      </div>
      <ol className="flex flex-col">
        {Array.from({ length: 5 }, (_, i) => {
          const q = f.queue[i];
          return (
            <li
              key={i}
              className="grid min-h-12 grid-cols-[1rem_1rem_minmax(0,1fr)_3rem] items-center gap-3 border-t border-wall py-2"
            >
              <span className={cn("font-pixel text-sm", q ? "text-amber" : "text-wall")}>{i + 1}</span>
              {q ? <JobIcon job={q.job} /> : <i aria-hidden className="size-4 bg-panel-2" />}
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className={cn("truncate text-sm", q ? "text-sand" : "text-muted-foreground")}>
                  {q ? q.label : i === 0 && f.ready ? "Nothing to do. Everything is tended." : "—"}
                </span>
                <span aria-hidden className="h-1 bg-panel-2">
                  {q && (
                    <span
                      className={cn("block h-1 origin-left", JOB_BAR[q.job])}
                      style={{ transform: `scaleX(${q.pct / 100})` }}
                    />
                  )}
                </span>
              </span>
              <span className="text-right text-sm text-sand tabular-nums">{q ? q.score.toFixed(1) : ""}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Di bawah peta: apa yang sedang dikerjakan robot, dan 5 kebutuhan paling mendesak. */
export function FarmCards() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <NowCard />
      <QueueCard />
    </div>
  );
}
