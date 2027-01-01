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
import { sourceText } from "@/components/farm/farm-log";

/** Stream ditutup setelah sekian lama tidak dilihat; backend lalu menjeda kebun bila tanpa penonton. */
const LEAVE_MS = 20_000;

/**
 * Menyambung ke kebun hanya selama petanya dilihat dan tab-nya aktif: setiap penonton membuat backend
 * terus memanggil model. Meninggalkan halaman (Activity disembunyikan) langsung memutusnya.
 */
export function FarmDriver() {
  useEffect(() => {
    const el = document.getElementById("farm");
    if (!el) return;
    const farm = getFarm();
    let near = false;
    let unsub: (() => void) | null = null;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(leaving);
      if (near && !document.hidden) farm.open();
      else leaving = setTimeout(() => farm.close(), LEAVE_MS);
      if (near) unsub ??= onTick((dt) => farm.advance(dt), { pre: true });
      else {
        unsub?.();
        unsub = null;
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      clearTimeout(leaving);
      unsub?.();
      farm.close();
    };
  }, []);
  return null;
}

/** Skala gambar terbesar; di atas ini browser yang memperbesar. */
const MAX_SCALE = 6;

/**
 * Peta kebun. Ukurannya murni dari CSS (selebar kolomnya, atau setinggi sisa layar), jadi tempatnya sudah
 * pas sejak HTML pertama dan tidak pernah bergeser. JS hanya memilih resolusi canvas: kelipatan bulat
 * pertama di atas ukuran tampilnya, lalu browser mengecilkannya dengan halus. Dengan begitu semua piksel
 * dunia tampil sama besar di ukuran berapa pun.
 */
export function FarmWorld({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const buffer = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const fit = () => {
      const real = (cv.clientWidth * (window.devicePixelRatio || 1)) / WORLD_W;
      const k = Math.min(MAX_SCALE, Math.max(1, Math.ceil(real - 0.02)));
      if (cv.width !== WORLD_W * k) {
        cv.width = WORLD_W * k;
        cv.height = WORLD_H * k;
      }
      cv.style.imageRendering = real > k ? "pixelated" : "auto";
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);

  useCanvasTicker(canvas, (ctx, clock) => {
    buffer.current ??= mkc(WORLD_W, WORLD_H);
    drawWorld(ctx2d(buffer.current), getFarm(), clock);
    ctx.drawImage(buffer.current, 0, 0, ctx.canvas.width, ctx.canvas.height);
  });

  return (
    // 1.6 = rasio dunia; 12.5rem = navigasi, judul peta, kalimat di bawahnya, bingkai, dan jarak bawah
    <figure className={cn("flex w-full max-w-[max(16rem,calc((100svh-12.5rem)*1.6+6px))] flex-col gap-3", className)}>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-pixel text-sm">Real world</span>
        <span className="bg-background px-1.5 text-sm text-muted-foreground">
          <span className="sm:hidden">shared, live</span>
          <span className="hidden sm:inline">one farm, shared by everyone watching</span>
        </span>
      </figcaption>
      <div className="relative border-3 shadow-px-lg shadow-bark max-sm:shadow-px">
        <canvas
          ref={canvas}
          width={WORLD_W}
          height={WORLD_H}
          role="img"
          aria-label="The farm: a little robot farmer waters, sows, harvests and feeds the animals"
          className="block h-auto w-full bg-grass"
        />
        <FarmOverlay />
        <FarmThought />
      </div>
    </figure>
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
    <div className="flex min-h-[calc(3lh+1rem)] flex-col justify-center gap-x-6 gap-y-0.5 border-t-3 bg-card px-3 py-2 text-sm sm:min-h-[calc(2lh+1.25rem)] sm:px-4 xl:flex-row xl:items-center xl:justify-between">
      <p className="line-clamp-2 min-w-0 text-pretty sm:max-xl:line-clamp-1">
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
        <h2 id="farm-now" className="font-pixel text-xs text-muted-foreground">
          now
        </h2>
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
        <h2 id="farm-queue" className="font-pixel text-xs text-muted-foreground">
          needs queue
        </h2>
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

/** Di samping peta (di HP: di bawahnya): apa yang sedang dikerjakan robot, dan 5 kebutuhan paling mendesak. */
export function FarmCards({ className }: { className?: string }) {
  return (
    <div className={cn("grid gap-6", className)}>
      <NowCard />
      <QueueCard />
    </div>
  );
}
