"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot } from "@/components/kit/bot";
import { Robot } from "@/components/kit/robot";
import { Traveller } from "@/components/site/page-wipe";
import { SKY } from "@/components/site/world-look";
import { PixelPlate } from "@/components/ui/pixel-button";
import { track } from "@/lib/analytics";
import { useReducedMotion } from "@/lib/hooks";
import { onTick } from "@/lib/kit/ticker";
import type { Panorama } from "@/lib/scene/panorama";
import type { Box } from "@/lib/scene/world";
import { ORDER, ROBOTS, robotAt, type Project } from "@/lib/site/robots";
import { cn } from "@/lib/utils";

const HEADLINE = "Four robots. Pick one.";

/** dither pertama, lalu kamera maju ke pintu saat dipilih (ms) */
const REVEAL_MS = 620;
const OPEN_MS = 430;
/** kursor harus diam sejenak di satu robot, supaya melintas saja tidak memutar jamnya bolak-balik */
const INTENT_MS = 70;
const SWIPE_PX = 44;
const WIDE = "(min-width: 36rem) and (orientation: landscape)";

const never = () => () => {};
/** Robot yang sedang "bangun" menurut jam pengunjung. Server belum tahu jamnya, jadi mulai dari tengah malam. */
const useLocalRobot = () => useSyncExternalStore(never, () => robotAt(new Date().getHours()), (): Project => "maze");

/** Huruf-hurufnya jatuh satu per satu. */
function Word({ text }: { text: string }) {
  return [...text].map((ch, i) => (
    <span key={i} className="inline-block motion-safe:animate-drop" style={{ animationDelay: `${60 + i * 36}ms` }}>
      {ch}
    </span>
  ));
}

/**
 * Landing: empat robot di satu garis tanah, satu langit. Memilih robot memutar jam ke jamnya dan memunculkan
 * bangunannya (lib/scene/panorama.ts), jadi yang tampil selalu satu judul, satu bangunan, dan satu tombol.
 *
 * Layar lebar: keempatnya berbaris; kursor atau Tab memilih, klik masuk. HP: robot terpilih naik ke panggung,
 * yang lain menunggu di deretan bawah; ketuk atau geser memilih, tombolnya masuk. Tiap robot tetap link
 * biasa, jadi tanpa JavaScript halamannya masih bisa dipakai.
 *
 * `end` (penutup halaman) naik menutupi panggung dengan tepi dither.
 */
export function LineUp({ end }: { end: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const router = useRouter();
  const local = useLocalRobot();
  const [picked, pick] = useState<Project | null>(null);
  const hot = picked ?? local;

  /** yang dibaca loop gambar; diisi dari render terakhir */
  const live = useRef<{ hot: Project; refresh: (() => void) | null }>({ hot, refresh: null });
  const seen = useRef(false);
  const opening = useRef(false);
  const intent = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** sentuhan yang sedang berlangsung, dan robot yang baru dipilih olehnya (klik-nya belum berarti masuk) */
  const touch = useRef<{ x: number; y: number } | null>(null);
  const tapped = useRef<Project | null>(null);

  useEffect(() => {
    live.current.hot = hot;
    live.current.refresh?.();
  }, [hot]);

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!el || !cv || !ctx) return;
    let dead = false;
    let scene: Panorama | null = null;
    let unsub: (() => void) | null = null;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let s = 2;
    let w = 0;
    let h = 0;
    let born = -1;
    let pointer: { x: number; y: number } | null = null;

    const rect = (n: Element): Box => {
      const a = el.getBoundingClientRect();
      const b = n.getBoundingClientRect();
      return [(b.left - a.left) / s, (b.top - a.top) / s, (b.right - a.left) / s, (b.bottom - a.top) / s];
    };
    const still = () => scene?.draw(2400, null);
    const refresh = () => {
      if (!scene) return;
      const copy = el.querySelector("[data-copy]");
      if (copy) {
        const [x0, y0, x1, y1] = rect(copy);
        scene.calm = [x0 - 4, y0 - 4, x1 + 4, y1 + 4];
      }
      if (!reduce) return;
      scene.snap(live.current.hot);
      still();
    };
    const layout = () => {
      if (!scene) return;
      s = parseFloat(getComputedStyle(el).getPropertyValue("--s")) || 2;
      w = Math.ceil(el.clientWidth / s);
      h = Math.ceil(el.clientHeight / s);
      cv.width = w;
      cv.height = h;
      cv.style.width = `${w * s}px`;
      cv.style.height = `${h * s}px`;
      const wide = window.matchMedia(WIDE).matches;
      scene.layout({
        w,
        h,
        gy: Math.round(rect(el.querySelector("[data-ground]")!)[1]),
        spots: ORDER.map((p) => {
          const [x0, , x1] = rect(el.querySelector(`[data-pane="${p}"]`)!);
          return wide ? (x0 + x1) / 2 : w / 2;
        }),
        upright: !wide,
      });
      refresh();
    };
    const frame = (dt: number, clock: number) => {
      if (!scene) return;
      if (born < 0) born = clock;
      const age = clock - born;
      scene.step(dt, age > REVEAL_MS * 0.6 ? live.current.hot : null);
      scene.draw(clock, pointer, age / REVEAL_MS);
    };

    const io = new IntersectionObserver(([entry]) => {
      if (reduce) return;
      if (entry.isIntersecting) unsub ??= onTick(frame);
      else {
        unsub?.();
        unsub = null;
      }
    });
    const ro = new ResizeObserver(() => {
      if (Math.ceil(el.clientWidth / s) === w && Math.ceil(el.clientHeight / s) === h) return;
      clearTimeout(pending);
      pending = setTimeout(layout, 120);
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const b = el.getBoundingClientRect();
      pointer = { x: (e.clientX - b.left) / s, y: (e.clientY - b.top) / s };
    };
    const leave = () => (pointer = null);
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", leave);

    (async () => {
      const { makePanorama } = await import("@/lib/scene/worlds");
      const made = await makePanorama(ctx);
      if (dead) return;
      scene = made;
      // kunjungan pertama: jam berputar dari tengah malam ke jam pengunjung. Kembali ke sini: langsung di tempatnya
      if (seen.current) scene.snap(live.current.hot);
      seen.current = true;
      live.current.refresh = refresh;
      layout();
      el.dataset.ready = "";
      ro.observe(el);
      io.observe(el);
    })().catch((e) => {
      // aset gagal dimuat: warna langit, judul, robot, dan link-nya tetap bekerja
      if (process.env.NODE_ENV !== "production") console.error(e);
    });

    const state = live.current;
    return () => {
      dead = true;
      state.refresh = null;
      clearTimeout(pending);
      clearTimeout(intent.current);
      io.disconnect();
      ro.disconnect();
      unsub?.();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      // halaman disembunyikan (Activity): kamera kembali ke tempatnya untuk kunjungan berikutnya
      opening.current = false;
      for (const anim of el.getAnimations()) anim.cancel();
    };
  }, [reduce]);

  const choose = (project: Project) => {
    clearTimeout(intent.current);
    if (!opening.current) pick(project);
  };

  /** Kamera maju ke pintu robot yang dipilih, baru halamannya naik. */
  const enter = (e: { preventDefault: () => void }, project: Project) => {
    if (tapped.current === project) {
      // ketukan pertama pada robot yang belum terpilih hanya memilihnya
      tapped.current = null;
      e.preventDefault();
      return;
    }
    track("project_select", { project, source: "hero" });
    const el = box.current;
    if (reduce || !el || !("ready" in el.dataset)) return;
    e.preventDefault();
    if (opening.current) return;
    choose(project);
    opening.current = true;
    const door = el.querySelector(`[data-pane="${project}"] [data-door]`)!.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    el.style.transformOrigin = `${door.left + door.width / 2 - b.left}px ${door.bottom - b.top}px`;
    el.animate([{ transform: "none" }, { transform: "scale(1.35)" }], { duration: OPEN_MS, easing: "cubic-bezier(0.6, 0, 0.3, 1)", fill: "forwards" });
    setTimeout(() => router.push(ROBOTS[project].href, { transitionTypes: ["dive"] }), OPEN_MS);
  };

  const look = SKY[hot];
  const { word, line } = ROBOTS[hot];
  const at = ORDER.indexOf(hot);

  return (
    <div className="relative bg-night">
      {/* panggungnya di luar <main> supaya tetap menempel di layar sampai penutup menutupinya */}
      <main id="main" className="contents">
        <div className="sticky top-0 z-0 h-svh min-h-[32rem] overflow-hidden cols:min-h-[20rem]">
          <div
            ref={box}
            className="lineup-scale @container relative isolate size-full touch-pan-y"
            onPointerDown={(e) => {
              touch.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const from = touch.current;
              touch.current = null;
              if (!from) return;
              const dx = e.clientX - from.x;
              if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(e.clientY - from.y) * 1.5) return;
              choose(ORDER[Math.min(ORDER.length - 1, Math.max(0, at - Math.sign(dx)))]);
            }}
          >
            <h1 className="sr-only">{HEADLINE}</h1>
            <p
              aria-hidden
              className={cn(
                "absolute inset-x-4 top-[calc(env(safe-area-inset-top)+1rem)] text-center font-pixel text-base cols:right-auto cols:left-6 cols:text-left cols:[@media(max-height:34rem)]:hidden lg:cols:left-8",
                look.text,
              )}
            >
              {HEADLINE}
            </p>

            {/* judul robot terpilih: di HP di tengah, di layar lebar tepat di atas robotnya */}
            <div
              key={hot}
              aria-hidden
              data-copy
              style={{ "--at": `${4.5 + (at + 0.5) * 22.75}%` } as CSSProperties}
              className={cn("absolute top-(--word-top) left-1/2 flex w-max max-w-[92cqw] -translate-x-1/2 flex-col items-center gap-2 text-center cols:left-(--at) xl:gap-3", look.text)}
            >
              <p className={cn("font-pixel text-(length:--word) leading-[0.85] whitespace-nowrap uppercase [text-shadow:0.0625em_0.0625em_0_var(--drop)]", look.word)}>
                <Word text={word} />
              </p>
              <p className="max-w-[24ch] text-base leading-snug text-balance motion-safe:animate-rise motion-safe:[animation-delay:160ms] cols:[@media(max-height:30rem)]:hidden xl:text-lg">{line}</p>
            </div>

            <div aria-hidden data-ground className="absolute inset-x-0 bottom-0 -z-20 h-(--ground) bg-panel" />
            <nav aria-label="Pick a robot" className="absolute inset-x-4 bottom-[calc(var(--safe)+4.25rem)] cols:inset-x-[4.5%] cols:inset-y-0">
              <ul className="grid h-full grid-cols-4">
                {ORDER.map((project, i) => {
                  const on = project === hot;
                  const robot = ROBOTS[project];
                  return (
                    <li key={project} style={{ "--i": i } as CSSProperties} className="relative">
                      <Link
                        href={robot.href}
                        data-pane={project}
                        transitionTypes={["dive"]}
                        onNavigate={(e) => enter(e, project)}
                        onPointerEnter={(e) => {
                          if (e.pointerType !== "mouse") return;
                          clearTimeout(intent.current);
                          intent.current = setTimeout(() => choose(project), INTENT_MS);
                        }}
                        onPointerLeave={() => clearTimeout(intent.current)}
                        onPointerDown={(e) => {
                          tapped.current = e.pointerType !== "mouse" && !on ? project : null;
                          choose(project);
                        }}
                        onFocus={(e) => e.currentTarget.matches(":focus-visible") && choose(project)}
                        className="group/pane relative flex h-full flex-col items-center justify-end gap-1.5 pt-2 pb-2 outline-none select-none [-webkit-touch-callout:none] cols:p-0"
                      >
                        <span className="sr-only">{`${robot.name}. ${robot.line} ${robot.enter}.`}</span>
                        {/* HP: robot terpilih melompat dari deretan ke tengah panggung, dua kali lebih besar */}
                        <span
                          aria-hidden
                          className={cn(
                            "relative block origin-bottom motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out-expo cols:absolute cols:bottom-[calc(var(--ground)-var(--u))]",
                            on && "z-10 translate-x-[calc((1.5-var(--i))*25cqw-(1.5-var(--i))*0.5rem)] -translate-y-(--lift) scale-(--zoom) cols:translate-none",
                          )}
                        >
                          <Traveller robot={project}>
                            <span data-door className="block">
                              <span className="block motion-safe:animate-bot-drop" style={{ animationDelay: `${120 + i * 90}ms` }}>
                                <span key={on ? "hot" : "calm"} className={cn("block", on && "motion-safe:animate-bot-hop motion-safe:[animation-iteration-count:2]")}>
                                  {/* deretan HP terlalu kecil untuk sosok lengkap Alcyone */}
                                  {project === "alcyone" && !on && <Bot name="alcyone" className="cols:hidden" />}
                                  <Robot project={project} hot={on} className={project === "alcyone" && !on ? "hidden cols:block" : undefined} />
                                </span>
                              </span>
                            </span>
                          </Traveller>
                        </span>
                        <span
                          aria-hidden
                          className={cn(
                            "font-pixel text-sm text-milk transition-opacity duration-200 cols:absolute cols:bottom-[calc((var(--ground)-3.25rem)/2)] cols:flex cols:h-13 cols:items-center cols:text-base",
                            on ? "underline decoration-2 underline-offset-4 cols:hidden" : "opacity-85",
                          )}
                        >
                          {robot.word}
                        </span>
                        {on && (
                          <span aria-hidden className={cn("absolute bottom-[calc((var(--ground)-3.25rem)/2)] hidden cols:block", look.text)}>
                            <PixelPlate className="motion-safe:animate-rise" faceClassName="min-h-13 whitespace-nowrap xl:px-6 xl:text-base group-hover/pane:-translate-0.5 group-active/pane:translate-1">
                              {robot.enter}
                            </PixelPlate>
                          </span>
                        )}
                        <span aria-hidden className="absolute -inset-x-0.5 inset-y-0 hidden border-4 border-milk group-focus-visible/pane:block cols:inset-y-2" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <Link
              href={ROBOTS[hot].href}
              transitionTypes={["dive"]}
              onNavigate={(e) => {
                tapped.current = null;
                enter(e, hot);
              }}
              className={cn("group/pane absolute inset-x-4 bottom-(--safe) mx-auto block max-w-md outline-none cols:hidden", look.text)}
            >
              <PixelPlate size="lg" className="flex w-full" faceClassName="group-active/pane:translate-1 group-focus-visible/pane:outline-2 group-focus-visible/pane:outline-offset-4 group-focus-visible/pane:outline-milk">
                {ROBOTS[hot].enter}
              </PixelPlate>
            </Link>

            <canvas ref={canvas} aria-hidden className="pixelated pointer-events-none absolute top-0 left-0 -z-10 block" />
          </div>
        </div>
      </main>
      {/* tepinya mulai di bawah layar, jadi tombol di dasar panggung tidak tertutup sebelum digulir */}
      <div className="lineup-scale pointer-events-none relative z-20 pt-[calc(20*var(--s))] *:pointer-events-auto">
        <div aria-hidden className="absolute inset-x-0 top-0 h-[calc(20*var(--s))] bg-night mask-[url(/assets/edge-top.png)] mask-size-[auto_100%] mask-repeat-x [image-rendering:pixelated]" />
        {end}
      </div>
    </div>
  );
}
