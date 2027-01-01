"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useMail, useReducedMotion, useScrub } from "@/lib/hooks";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { getMail, percent } from "@/lib/mail/store";
import type { StoryBelt } from "@/lib/mail/story";
import { STILL_AT, beatAt, chapterProgress } from "@/lib/mail/story-beats";

/** Dua surat karangan. Paling banyak 14 kata: satu lampu pemindai per kata (drawScanner di lib/mail/story.ts). */
const LETTERS = {
  spam: { label: "Prize scam", spam: true, words: "Congratulations! You won $5,000. Send us your card number today to claim it.".split(" ") },
  safe: { label: "Note from Dad", spam: false, words: "Hi, it's Dad. I left the spare key under the blue flower pot.".split(" ") },
};
type Pick = keyof typeof LETTERS;

/** Ambang yang sedang dipakai model di server; 78% sebelum tersambung. */
export function Threshold() {
  return <>{percent(useMail((v) => v.threshold))}</>;
}

/** tinggi dunia terkecil yang masih memuat kotak masuk di atas dan keranjang di bawah */
const MIN_H = 154;
/** jarak terkecil antar tempat supaya lemari, robot, dan mesinnya tidak bertumpuk */
const MIN_GAP = 100;

/** Terlalu pendek untuk panggung menempel (HP mendatar, Safari di HP kecil): pakai versi diamnya. */
const LOW = "(max-height: 37rem), (max-width: 22.5rem) and (max-height: 41rem)";
function subscribeLow(fn: () => void) {
  const mq = window.matchMedia(LOW);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/**
 * Panggung yang digerakkan gulir: posisi gulir = perjalanan satu surat. Di layar lebar tiap keterangan
 * berdiri tepat di atas mesinnya; di layar sempit kameranya ikut surat dan keterangannya bergantian di
 * bawah. Reduced motion dan layar sangat pendek: tanpa sticky, satu gambar diam dan semua keterangan berjejer.
 */
export function MailStoryStage({ intro, captions }: { intro: ReactNode; captions: { title: string; body: ReactNode }[] }) {
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const at = useRef(0);
  const [pick, setPick] = useState<Pick>("spam");
  const shown = useRef(LETTERS[pick]);
  const [progress, setProgress] = useState({ chapter: 0, read: 0, stamped: false });
  const reduce = useReducedMotion();
  const low = useSyncExternalStore(
    subscribeLow,
    () => window.matchMedia(LOW).matches,
    () => false,
  );
  const still = reduce || low;
  const { words, spam } = LETTERS[pick];
  const { chapter, read, stamped } = still ? beatAt(STILL_AT, words.length) : progress;

  useEffect(() => {
    shown.current = LETTERS[pick];
  }, [pick]);

  const update = (p: number, count: number) => {
    const next = beatAt(p, count);
    setProgress((b) => (b.chapter === next.chapter && b.read === next.read && b.stamped === next.stamped ? b : next));
  };
  useScrub(track, (p) => {
    at.current = p;
    update(p, words.length);
    list.current?.querySelectorAll<HTMLElement>("[data-fill]").forEach((el, i) => {
      el.style.transform = `scaleX(${chapterProgress(p, i)})`;
    });
  });

  useEffect(() => {
    const el = frame.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!el || !cv || !ctx) return;
    let dead = false;
    let belt: StoryBelt | null = null;
    let visible = false;
    let unsub: (() => void) | null = null;
    let drawn = "";

    const layout = () => {
      if (!belt) return;
      const dpr = window.devicePixelRatio || 1;
      const b = el.getBoundingClientRect();
      const cols = [...(list.current?.children ?? [])].map((li) => li.getBoundingClientRect());
      // keterangan berjejer satu baris = layar lebar; selain itu kameranya yang mengikuti surat
      const wide = window.matchMedia("(min-width: 64rem)").matches && cols.length === 4;
      const gap = wide ? cols[1].left - cols[0].left : Infinity;
      // skala terbesar yang muat, dalam piksel perangkat bulat supaya semua piksel sama besar
      const s = Math.max(1, Math.floor(Math.min(b.height / MIN_H, gap / MIN_GAP, 4) * dpr) / dpr);
      const view = Math.ceil(b.width / s);
      const h = Math.ceil(b.height / s);
      cv.width = view;
      cv.height = h;
      cv.style.width = `${view * s}px`;
      cv.style.height = `${h * s}px`;
      const mid = (i: number) => Math.round((cols[i].left + cols[i].width / 2 - b.left) / s);
      belt.layout({ view, h, spots: wide ? [mid(0), mid(1), mid(2), mid(3)] : null });
      drawn = "";
      paint(0);
    };
    const paint = (clock: number) => {
      const p = still ? STILL_AT : at.current;
      const letter = shown.current;
      const { threshold } = getMail().getSnapshot();
      // lampu dan napas robot berganti paling cepat tiap 85 ms; di antaranya gambarnya sama
      const key = `${p}|${still ? 0 : Math.floor(clock / 85)}|${letter.label}|${threshold}`;
      if (!belt || key === drawn) return;
      drawn = key;
      belt.draw(ctx, p, clock, { spam: letter.spam, words: letter.words.length }, threshold, still);
    };

    const io = new IntersectionObserver(
      async ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          unsub?.();
          unsub = null;
          return;
        }
        if (!belt) {
          const faces = new Image();
          faces.src = "/assets/postman-room.png";
          const [{ StoryBelt }] = await Promise.all([import("@/lib/mail/story"), faces.decode()]);
          if (dead || belt) return;
          belt = new StoryBelt(faces);
          layout();
        }
        if (visible) unsub ??= onTick((_, clock) => paint(clock));
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      clearTimeout(pending);
      pending = setTimeout(layout, 100);
    });
    ro.observe(el);
    return () => {
      dead = true;
      clearTimeout(pending);
      io.disconnect();
      ro.disconnect();
      unsub?.();
    };
  }, [still]);

  return (
    <div ref={track} className={cn("relative", !still && "h-[520svh]")}>
      <div
        className={cn(
          "flex flex-col overflow-hidden",
          // HP pendek: judulnya naik ke belakang nav (nav pergi saat menggulir turun), pilihannya tetap di bawah nav
          still ? "pt-12" : "sticky top-0 h-svh pt-[calc(env(safe-area-inset-top)+4.75rem)] max-md:[@media(max-height:46rem)]:pt-[calc(env(safe-area-inset-top)+2.25rem)]",
        )}
      >
        <div className="mx-auto grid w-full max-w-site shrink-0 gap-3 px-4 max-md:[@media(max-height:46rem)]:gap-2 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-10 lg:px-8">
          <div className="flex flex-col gap-2 lg:gap-3">
            {intro}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-4">
              <ToggleGroup
                type="single"
                variant="outline"
                spacing={0}
                value={pick}
                onValueChange={(v) => {
                  // menekan pilihan yang sudah aktif tidak mengosongkannya
                  if (!v) return;
                  setPick(v as Pick);
                  update(at.current, LETTERS[v as Pick].words.length);
                }}
                aria-label="Letter to send down the belt"
                className="border-3 border-inkpad bg-letter"
              >
                {(Object.keys(LETTERS) as Pick[]).map((key) => (
                  <ToggleGroupItem
                    key={key}
                    value={key}
                    className="min-h-11 border-0 font-mono text-sm text-inkpad group-data-[spacing=0]/toggle-group:px-3 hover:bg-crease/60 active:bg-crease data-[state=on]:bg-inkpad data-[state=on]:text-letter data-[state=on]:hover:bg-inkpad"
                  >
                    {LETTERS[key].label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <p className="text-sm leading-snug text-muted-foreground max-sm:max-w-[9ch] max-[22.5rem]:max-w-none">
                <span className="max-sm:hidden">Two made-up letters, not live results.</span>
                <span className="sm:hidden">Made up, not live</span>
              </p>
            </div>
          </div>

          <div className="relative z-10 border-3 border-inkpad bg-letter shadow-px shadow-oak/45">
            <div aria-hidden className="airmail-band [--s:1px]" />
            <p className="min-h-[calc(3lh+1rem)] px-3 py-2 text-base leading-[1.7] max-md:[@media(max-height:46rem)]:py-1.5 max-md:[@media(max-height:46rem)]:leading-[1.55] sm:min-h-[calc(2lh+1.5rem)] sm:py-3 sm:pr-32 sm:pl-5 sm:text-lg sm:leading-[1.7]">
              {words.map((w, i) => (
                <Fragment key={i}>
                  <span
                    className={cn(
                      "border-b-3 px-0.5 transition-colors duration-150",
                      i >= read ? "border-transparent text-inkpad/70"
                      : stamped ? (spam ? "border-stamp bg-blush" : "border-slot bg-sage")
                      : i === read - 1 && chapter === 1 ? "border-badge bg-badge"
                      : "border-crease",
                    )}
                  >
                    {w}
                  </span>{" "}
                </Fragment>
              ))}
            </p>
            {stamped && (
              <span
                className={cn(
                  "pointer-events-none absolute right-3 -bottom-4 -rotate-8 sm:bottom-1.5 border-4 bg-letter px-2 pt-0.5 pb-1 font-pixel text-base leading-none motion-safe:animate-stamp sm:right-5 sm:text-2xl",
                  spam ? "border-stamp text-stamp" : "border-slot text-slot",
                )}
              >
                {spam ? "Spam" : "Safe"}
              </span>
            )}
          </div>
        </div>

        {/* di HP keterangannya di bawah gambar, di layar lebar di atas mesinnya masing-masing */}
        <ol
          ref={list}
          className={cn(
            "order-last grid shrink-0 border-t-3 border-inkpad bg-background px-4 pt-3 sm:px-6 md:pb-6",
            "lg:order-none lg:mx-auto lg:mt-6 lg:w-full lg:max-w-site lg:grid-cols-4 lg:gap-x-6 lg:border-0 lg:bg-transparent lg:px-8 lg:pt-0 lg:pb-3",
            still ? "gap-5 pb-10 sm:max-lg:grid-cols-2" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]",
          )}
        >
          {captions.map(({ title, body }, i) => (
            <li
              key={title}
              className={cn(
                !still && "max-lg:col-start-1 max-lg:row-start-1 max-lg:transition-opacity max-lg:duration-200",
                !still && i !== chapter && "max-lg:opacity-0",
              )}
            >
              <span aria-hidden className={cn("mb-2 block h-1.5 border-2 border-inkpad bg-letter", still && "hidden")}>
                <i data-fill className="block h-full origin-left bg-stamp" style={{ transform: "scaleX(0)" }} />
              </span>
              <h3 className={cn("font-pixel text-base leading-tight transition-colors duration-200 sm:text-lg", i === chapter ? "text-stamp" : "text-inkpad")}>{title}</h3>
              <p className="mt-1 max-w-[46ch] text-base leading-snug text-pretty">{body}</p>
            </li>
          ))}
        </ol>

        <div ref={frame} className={cn("relative mt-3 min-h-0 overflow-hidden lg:mt-0", still ? "h-[22rem]" : "flex-1")}>
          <canvas
            ref={canvas}
            role="img"
            aria-label="One letter on the conveyor belt: it waits in line, passes the scanner, stops on a scale with a dial, then goes up a glass tube to the inbox or down into the shredder."
            className="pixelated absolute bottom-0 left-0 block"
          />
        </div>
      </div>
    </div>
  );
}
