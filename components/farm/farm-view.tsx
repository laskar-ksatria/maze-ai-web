"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useCanvasTicker } from "@/components/farm/farm-canvas";
import { onTick } from "@/lib/kit/ticker";
import { useFarm } from "@/lib/hooks";
import { ctx2d, mkc } from "@/lib/farm/art";
import { WORLD_H, WORLD_W, drawJobIcon, drawWorld } from "@/lib/farm/draw";
import { BAG, FEED, TANK } from "@/lib/farm/layout";
import { getFarm, type Job } from "@/lib/farm/store";
import { PixelButton } from "@/components/ui/pixel-button";
import { onTrip } from "@/lib/site/journey";
import { sourceText } from "@/components/farm/farm-log";

/** Stream ditutup setelah sekian lama tidak dilihat; backend lalu menjeda kebun bila tanpa penonton. */
const LEAVE_MS = 20_000;

/**
 * Menyambung ke kebun hanya selama section #farm dilihat dan tab-nya aktif: setiap penonton membuat
 * backend terus memanggil model. Section ini tepat di bawah hero, jadi belum menyambung selama
 * pengunjung masih di hero atau hanya terbawa gulir otomatis menuju Maze. Tidak merender apa pun.
 */
export function FarmDriver() {
  useEffect(() => {
    const el = document.getElementById("farm");
    if (!el) return;
    const farm = getFarm();
    let near = false;
    let passing = false;
    let unsub: (() => void) | null = null;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(leaving);
      if (near && !passing && !document.hidden) farm.open();
      else leaving = setTimeout(() => farm.close(), LEAVE_MS);
      if (near && !unsub) unsub = onTick((dt) => farm.advance(dt), { pre: true });
      else if (!near) {
        unsub?.();
        unsub = null;
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        update();
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    const offTrip = onTrip((phase, trip) => {
      passing = phase === "start" && trip.project !== "farm";
      update();
    });
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      offTrip();
      document.removeEventListener("visibilitychange", update);
      clearTimeout(leaving);
      unsub?.();
      farm.close();
    };
  }, []);
  return null;
}

// bingkai cokelat 3px di tiap sisi
const FRAME = 3;
// jarak bebas di atas panel dan di bawah peta (termasuk bayangannya) saat "satu layar"
const MARGIN = 40;

/**
 * Dibuka lewat /#demo: browser sudah menggulir ke section Maze sebelum peta di atasnya punya ukuran
 * akhir, jadi tujuannya bergeser. Betulkan sekali, kecuali pengunjung sudah berinteraksi atau
 * browser sedang memulihkan posisi gulir (reload, Back).
 */
function keepHashTarget() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (window.location.hash !== "#demo" || nav?.type !== "navigate") return;
  if (performance.now() > 3000 || navigator.userActivation?.hasBeenActive) return;
  const land = () => document.getElementById("demo")?.scrollIntoView({ behavior: "instant", block: "start" });
  land();
  // gulir halus bawaan browser masih bisa maju satu frame setelah dihentikan
  requestAnimationFrame(() => requestAnimationFrame(land));
}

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
  const thought = useRef<HTMLDivElement>(null);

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
      const ah = Math.max(160, viewH - above - FRAME - MARGIN - (thought.current?.offsetHeight ?? 0));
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
    keepHashTarget();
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
      {/* lebar = peta + bingkai. Sebelum diukur: perkiraan dari tinggi layar (13.875rem = isi di atas dan
          di bawah peta, 1.6 = rasio dunia), supaya section di bawahnya nyaris tidak bergeser */}
      <figure className="mx-auto flex w-[calc(var(--map-w,calc((100svh_-_13.875rem)_*_1.6))_+_6px)] max-w-full flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm">Real world</span>
          <span className="text-sm text-muted-foreground">
            <span className="sm:hidden">shared, live</span>
            <span className="hidden sm:inline">one farm, shared by everyone watching</span>
          </span>
        </figcaption>
        <div data-grow className="relative border-3 shadow-px-lg shadow-bark">
          <canvas
            ref={canvas}
            width={WORLD_W}
            height={WORLD_H}
            role="img"
            aria-label="The farm: a little robot farmer waters, sows, harvests and feeds the animals"
            className="pixelated block h-auto w-full bg-grass"
          />
          <FarmOverlay />
          <div ref={thought}>
            <FarmThought />
          </div>
        </div>
      </figure>
    </div>
  );
}

/** Di atas peta sebelum snapshot pertama datang, dan saat kebun tidak bisa dijangkau. */
function FarmOverlay() {
  const f = useFarm();
  const show = !f.ready || f.link === "down";
  return (
    <div
      inert={!show}
      aria-live="polite"
      className={cn(
        "absolute inset-0 grid place-items-center p-4 transition-opacity duration-300 ease-out motion-reduce:transition-none",
        show ? "bg-bark/45" : "pointer-events-none opacity-0",
      )}
    >
      <div className="flex max-w-sm flex-col items-center gap-3 border-3 bg-card p-4 text-center sm:p-5">
        {f.problem ? (
          <>
            <p className="font-pixel text-sm sm:text-base">Farm offline</p>
            <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{f.problem}</p>
            <PixelButton onClick={() => getFarm().retry()} className="mr-1">
              Try again
            </PixelButton>
          </>
        ) : (
          <>
            <p className="font-pixel text-sm sm:text-base">Tuning in to the farm</p>
            <div aria-hidden className="relative h-4 w-40 overflow-hidden border-2 bg-background">
              <i className="absolute inset-y-0 left-0 w-1/3 bg-straw motion-safe:animate-scan" />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Kalimat terakhir dari model, menempel di bawah peta. Tingginya tetap supaya peta tidak bergeser. */
function FarmThought() {
  const { decision: d, robot } = useFarm();
  return (
    <div className="flex min-h-[calc(3lh+1rem)] flex-col justify-center gap-x-6 gap-y-0.5 border-t-3 bg-card px-3 py-2 text-sm sm:min-h-12 sm:flex-row sm:items-center sm:justify-between sm:px-4">
      <p className="line-clamp-2 min-w-0 text-pretty sm:line-clamp-1">
        {robot.inside ? "Zzz… asleep until morning." : d?.thought ? `“${d.thought}”` : "Waiting for the next thought…"}
      </p>
      <p className="shrink-0 text-xs text-muted-foreground tabular-nums">{d && !robot.inside ? sourceText(d) : "\u00a0"}</p>
    </div>
  );
}

const JOB_BAR: Record<Job, string> = {
  water: "bg-pond",
  sow: "bg-clay",
  harvest: "bg-straw",
  feed: "bg-ember",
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
            <i key={i} className={cn("h-3.5 w-4 border-2", i < value ? fill : "bg-muted")} />
          ))}
        </span>
        <span className="text-sm tabular-nums">
          {value}/{max}
        </span>
      </dd>
    </div>
  );
}

function NowCard() {
  const f = useFarm();
  const c = f.stats;
  return (
    <section aria-labelledby="farm-now" className="flex flex-col gap-4 border-3 bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-2">
        <h3 id="farm-now" className="font-pixel text-xs text-muted-foreground">
          now
        </h3>
        {/* 2 baris dicadangkan supaya kartu tidak naik-turun */}
        <p className={cn("min-h-[2lh] font-pixel text-base leading-snug text-pretty", f.robot.inside && "text-pond")}>
          {f.now}
        </p>
        <p className="min-h-[2lh] text-sm leading-relaxed text-pretty text-muted-foreground">
          {f.robot.mode === "walk" && f.decision?.route ? `Route: ${f.decision.route}` : ""}
        </p>
      </div>
      <dl className="flex flex-col gap-2.5">
        <Resource label="Water" value={f.robot.tank} max={TANK} fill="bg-pond" />
        <Resource label="Feed" value={f.robot.feed} max={FEED} fill="bg-straw" />
        <Resource label="Basket" value={f.robot.bag} max={BAG} fill="bg-tomato" />
      </dl>
      <p className="border-t border-tan pt-3 text-sm text-muted-foreground tabular-nums">
        today: watered <span className="text-foreground">{c.water}</span> · harvested{" "}
        <span className="text-foreground">{c.harvest}</span> · sown <span className="text-foreground">{c.sow}</span> · fed{" "}
        <span className="text-foreground">{c.feed}</span>
      </p>
    </section>
  );
}

function QueueCard() {
  const f = useFarm();
  return (
    <section aria-labelledby="farm-queue" className="flex flex-col border-3 bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pb-3">
        <h3 id="farm-queue" className="font-pixel text-xs text-muted-foreground">
          needs queue
        </h3>
        <span className="text-xs text-muted-foreground">score = seconds waiting × weight</span>
      </div>
      <ol className="flex flex-col">
        {Array.from({ length: 5 }, (_, i) => {
          const q = f.needs[i];
          return (
            <li
              key={i}
              className="grid min-h-12 grid-cols-[1rem_1rem_minmax(0,1fr)_3rem] items-center gap-3 border-t border-tan py-2"
            >
              <span className={cn("font-pixel text-sm", !q && "text-muted-foreground")}>{i + 1}</span>
              {q ? <JobIcon job={q.job} /> : <i aria-hidden className="size-4 bg-muted" />}
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className={cn("truncate text-sm first-letter:uppercase", !q && "text-muted-foreground")}>
                  {q ? q.label : i === 0 && f.ready ? "Nothing to do. Everything is tended." : "—"}
                </span>
                <span aria-hidden className="h-1.5 bg-muted">
                  {q && (
                    <span
                      className={cn("block h-1.5 origin-left", JOB_BAR[q.job])}
                      style={{ transform: `scaleX(${q.pct / 100})` }}
                    />
                  )}
                </span>
              </span>
              <span className="text-right text-sm tabular-nums">{q ? q.score.toFixed(1) : ""}</span>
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
    <div data-reveal className="grid gap-6 lg:grid-cols-2">
      <NowCard />
      <QueueCard />
    </div>
  );
}
