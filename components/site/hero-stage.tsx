"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useKit, useReducedMotion } from "@/lib/hooks";
import { track } from "@/lib/analytics";
import { SECTION, onTrip, travel, type Project } from "@/lib/site/journey";
import { measureStage, sizeCanvas } from "@/lib/scene/measure";
import type { Diorama, Light } from "@/lib/scene/diorama";

/** Seberapa jauh garis fajar bergeser saat satu sisi disorot: cukup untuk menidurkan robot satunya. */
const REACH = 54;
const REVEAL_MS = 620;

const LINKS: { project: Project; text: string }[] = [
  { project: "maze", text: "Maze AI, night shift. Finds its way out of a maze it can't see. Enter the maze." },
  { project: "farm", text: "Farm AI, day shift. Runs a whole farm on its own, then sleeps at night. Visit the farm." },
];

/**
 * Panggung hero. Isi yang sama dirender dua kali, sekali bertema malam dan sekali siang, lalu
 * dipotong tepat di garis fajar (clip-path). Canvas di belakangnya memotong di garis yang sama,
 * jadi teks, robot, dan dunianya berganti cahaya bersamaan ke mana pun garis itu bergeser.
 *
 * Yang bisa diklik adalah dua link transparan selebar separuh layar; kedua lapisan teks hanya
 * rupa. Tanpa JavaScript halaman tetap utuh: dua warna, dua robot, dan link yang bekerja.
 */
export function HeroStage({ title, night, day }: { title: string; night: ReactNode; day: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const nightLayer = useRef<HTMLDivElement>(null);
  const dayLayer = useRef<HTMLDivElement>(null);
  const hot = useRef<Project | null>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const { kit } = useKit();
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = root.current;
    const cv = canvas.current;
    const nl = nightLayer.current;
    const dl = dayLayer.current;
    const ctx = cv?.getContext("2d");
    if (!el || !cv || !nl || !dl || !ctx || !kit) return;

    let dead = false;
    let scene: Diorama | null = null;
    let s = 2;
    let w = 0;
    let h = 0;
    // posisi garis fajar dalam piksel dunia, kecepatannya, dan sapuan penuh saat proyek dipilih
    let seam = 0;
    let vel = 0;
    let sweep: Project | null = null;
    let born = -1;
    let unsub: (() => void) | null = null;
    let clipped = NaN;

    const clip = () => {
      const x = Math.round(Math.min(w, Math.max(0, seam)) * s);
      if (x === clipped) return;
      clipped = x;
      nl.style.clipPath = `inset(0 calc(100% - ${x}px) 0 0)`;
      dl.style.clipPath = `inset(0 0 0 ${x}px)`;
    };

    const layout = () => {
      if (!scene) return;
      const m = measureStage(el, nl);
      seam = w ? (seam / w) * m.stage.w : m.stage.cx;
      s = m.s;
      w = m.stage.w;
      h = m.stage.h;
      sizeCanvas(cv, m.stage, s);
      scene.layout(m.stage);
      clip();
      if (reduce) scene.draw(ctx, 0, 2400, { seam: w / 2, pointer: null, scroll: 0, reveal: 1 });
    };

    const light = (clock: number): Light => {
      const age = born < 0 ? 0 : clock - born;
      return {
        seam,
        pointer: pointer.current && { x: pointer.current.x / s, y: pointer.current.y / s },
        scroll: Math.min(1, Math.max(0, window.scrollY / (h * s || 1))),
        reveal: Math.min(1, age / REVEAL_MS),
      };
    };

    const frame = (dt: number, clock: number) => {
      if (!scene) return;
      if (born < 0) born = clock;
      const mid = w / 2;
      const goal =
        sweep === "maze" ? w + 24
        : sweep === "farm" ? -24
        : hot.current === "maze" ? mid + REACH
        : hot.current === "farm" ? mid - REACH
        : mid + Math.sin(clock / 1700) * 3;
      // pegas teredam: bisa berbalik arah kapan saja tanpa tersentak
      const k = sweep ? 90 : 46;
      const d = 2 * Math.sqrt(k) * 0.92;
      const t = Math.min(dt, 34) / 1000;
      vel += ((goal - seam) * k - vel * d) * t;
      seam += vel * t;
      clip();
      scene.draw(ctx, dt, clock, light(clock));
    };

    const io = new IntersectionObserver(([entry]) => {
      if (reduce) return;
      if (entry.isIntersecting && !unsub) unsub = onTick(frame);
      else if (!entry.isIntersecting && unsub) {
        unsub();
        unsub = null;
        // hero sudah di luar layar: kembali ke posisi awal untuk kunjungan berikutnya
        sweep = null;
        vel = 0;
        seam = w / 2;
        delete el.dataset.gone;
        clip();
      }
      // -2px: hero yang tepat di atas layar (setelah pindah ke section Maze) dihitung tidak terlihat
    }, { rootMargin: "-2px" });

    // dunia digambar ulang setelah ukuran jendela diam, bukan di setiap langkah geseran
    let pending: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      if (Math.ceil(el.clientWidth / s) === w && Math.ceil(el.clientHeight / s) === h) return;
      clearTimeout(pending);
      pending = setTimeout(layout, 120);
    });

    const offTrip = onTrip((phase, trip) => {
      if (phase === "start") {
        sweep = trip.project;
        if (trip.from) el.dataset.gone = trip.project;
      } else if (phase === "cancel") {
        sweep = null;
        delete el.dataset.gone;
      }
    });

    (async () => {
      // font ikut ditunggu: cakram dan bintang menghindari teks yang sudah berukuran akhir
      const [{ Diorama }] = await Promise.all([import("@/lib/scene/diorama"), document.fonts.ready]);
      if (dead) return;
      scene = new Diorama(ctx, kit);
      layout();
      ro.observe(el);
      io.observe(el);
    })();

    return () => {
      dead = true;
      clearTimeout(pending);
      io.disconnect();
      ro.disconnect();
      offTrip();
      unsub?.();
      nl.style.clipPath = "";
      dl.style.clipPath = "";
      delete el.dataset.gone;
    };
  }, [kit, reduce]);

  const setHot = (p: Project | null) => {
    hot.current = p;
    const el = root.current;
    if (!el) return;
    if (p) el.dataset.hot = p;
    else delete el.dataset.hot;
  };
  const setPress = (p: Project | null) => {
    const el = root.current;
    if (!el) return;
    if (p) el.dataset.press = p;
    else delete el.dataset.press;
  };
  const move = (e: PointerEvent) => {
    const box = root.current?.getBoundingClientRect();
    if (box && e.pointerType === "mouse") pointer.current = { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const go = (e: MouseEvent, project: Project) => {
    // buka di tab baru, dsb. tetap perilaku link biasa
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setHot(null);
    track("project_select", { project, source: "hero" });
    travel(project, nightLayer.current?.querySelector(`[data-bot="${project}"]`));
  };

  return (
    <header
      ref={root}
      id="top"
      onPointerMove={move}
      onPointerLeave={() => {
        pointer.current = null;
        setHot(null);
        setPress(null);
      }}
      className="group/hero scene-scale relative isolate min-h-[max(100svh,38rem)] overflow-hidden bg-night outline-none max-[22.5rem]:min-h-[max(100svh,43rem)]"
    >
      <h1 className="sr-only">{title}</h1>
      {/* warna dasar sebelum canvas siap: separuh malam, separuh siang, dan tanahnya */}
      <div aria-hidden className="absolute inset-y-0 right-0 left-1/2 -z-20 bg-ice" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-20 grid h-(--ground) grid-cols-2">
        <i className="border-t-4 border-steel bg-panel" />
        <i className="border-t-8 border-grass bg-clay" />
      </div>
      <canvas ref={canvas} aria-hidden className="pixelated pointer-events-none absolute top-0 left-0 -z-10 block" />

      <div ref={nightLayer} aria-hidden className="absolute inset-0 [clip-path:inset(0_50%_0_0)]">
        {night}
      </div>
      <div ref={dayLayer} aria-hidden className="day absolute inset-0 [clip-path:inset(0_0_0_50%)]">
        {day}
      </div>

      <nav aria-label="Projects" className="absolute inset-0 grid grid-cols-2">
        {LINKS.map(({ project, text }) => (
          <a
            key={project}
            href={`#${SECTION[project]}`}
            onClick={(e) => go(e, project)}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHot(project)}
            onPointerDown={() => {
              setHot(project);
              setPress(project);
            }}
            onPointerUp={() => setPress(null)}
            onPointerCancel={() => {
              setPress(null);
              setHot(null);
            }}
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && setHot(project)}
            onBlur={() => setHot(null)}
            className={cn(
              "select-none [-webkit-touch-callout:none] focus-visible:outline-4 focus-visible:-outline-offset-8",
              project === "maze" ? "focus-visible:outline-amber" : "focus-visible:outline-pond",
            )}
          >
            <span className="sr-only">{text}</span>
          </a>
        ))}
      </nav>
    </header>
  );
}
