/**
 * Perjalanan dari satu titik halaman ke section proyek: gulir halus dengan durasi sesuai jarak,
 * dan robot yang ikut berjalan (lihat site/courier.tsx). Selalu bisa disela: begitu pengunjung
 * menggulir, menyentuh, atau menekan tombol sendiri, gulir otomatis berhenti.
 */
import type Lenis from "lenis";

export type Project = "maze" | "farm";
export const SECTION: Record<Project, string> = { maze: "demo", farm: "farm" };

export type Trip = {
  project: Project;
  /** posisi awal robot di layar; null = tanpa robot yang ikut berjalan */
  from: DOMRect | null;
  /** posisi robot di layar setelah gulir selesai */
  to: { left: number; top: number; width: number } | null;
  start: number;
  end: number;
};
type Phase = "start" | "arrive" | "cancel";
type Listener = (phase: Phase, trip: Trip) => void;

const subs = new Set<Listener>();
let lenis: Lenis | null = null;
let current: { trip: Trip; stop: () => void } | null = null;

export const setLenis = (l: Lenis | null) => {
  lenis = l;
};

/** Dipanggil saat perjalanan mulai, sampai, atau disela. */
export function onTrip(fn: Listener) {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}
const emit = (phase: Phase, trip: Trip) => {
  for (const fn of subs) fn(phase, trip);
};

export const tripProgress = (t: Trip) =>
  t.end === t.start ? 1 : Math.min(1, Math.max(0, (window.scrollY - t.start) / (t.end - t.start)));

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Posisi scroll yang menaruh elemen di atas layar, dengan scroll-margin-top-nya. */
function restingScroll(el: HTMLElement) {
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return Math.round(Math.min(max, Math.max(0, el.getBoundingClientRect().top + window.scrollY - margin)));
}

/** Fokus pindah ke tujuan tanpa menggeser layar, jadi Tab berikutnya mulai dari sana. */
function settle(el: HTMLElement) {
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
}

/** Masukan pengunjung yang menyela gulir otomatis. */
const INPUTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Escape", "Tab"]);

/** Gulir halus ke elemen. `onEnd(true)` bila sampai, `onEnd(false)` bila disela. */
export function glideTo(el: HTMLElement, onEnd?: (done: boolean) => void) {
  current?.stop();
  const end = restingScroll(el);
  const distance = Math.abs(end - window.scrollY);
  if (reduced() || distance < 2) {
    window.scrollTo({ top: end, behavior: "instant" });
    settle(el);
    onEnd?.(true);
    return () => {};
  }
  // ±1 layar = 1,1 dtk; jarak jauh tidak bertambah lama secara linear
  const duration = Math.min(2, 0.75 + 0.36 * Math.sqrt(distance / window.innerHeight) + distance / 9000);

  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = (done: boolean) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    for (const type of INPUTS) window.removeEventListener(type, interrupt);
    if (done) settle(el);
    onEnd?.(done);
  };
  const interrupt = (e: Event) => {
    if (e instanceof KeyboardEvent && !SCROLL_KEYS.has(e.key)) return;
    // roda mouse sudah diambil alih Lenis sendiri; selain itu hentikan animasinya di tempat
    if (e.type !== "wheel") lenis?.reset();
    finish(false);
  };
  for (const type of INPUTS) window.addEventListener(type, interrupt, { passive: true });

  if (lenis) {
    lenis.scrollTo(end, { duration, easing: easeInOut, force: true, onComplete: () => finish(true) });
    // jaga-jaga bila Lenis dihentikan pihak lain sebelum selesai
    timer = setTimeout(() => finish(Math.abs(window.scrollY - end) < 4), duration * 1000 + 400);
  } else {
    // Lenis belum termuat: pakai gulir halus bawaan browser
    window.scrollTo({ top: end, behavior: "smooth" });
    const giveUp = performance.now() + 4000;
    const poll = () => {
      if (over) return;
      if (Math.abs(window.scrollY - end) < 2) finish(true);
      else if (performance.now() > giveUp) finish(false);
      else timer = setTimeout(poll, 60);
    };
    timer = setTimeout(poll, 120);
  }
  return () => finish(false);
}
/** Pergi ke section proyek. `robot` = elemen robot yang diklik, kalau ada, ikut sampai tujuan. */
export function travel(project: Project, robot: Element | null = null) {
  const section = document.getElementById(SECTION[project]);
  if (!section) return;
  const perch = document.querySelector(`[data-perch="${project}"]`);
  const end = restingScroll(section);
  const p = perch?.getBoundingClientRect();
  const trip: Trip = {
    project,
    from: robot && !reduced() ? robot.getBoundingClientRect() : null,
    to: p ? { left: p.left, top: p.top + window.scrollY - end, width: p.width } : null,
    start: window.scrollY,
    end,
  };
  const hash = `#${SECTION[project]}`;
  if (window.location.hash !== hash) window.history.pushState(null, "", hash);
  current?.stop();
  emit("start", trip);
  const stop = glideTo(section, (done) => {
    current = null;
    emit(done ? "arrive" : "cancel", trip);
  });
  if (!reduced() && trip.start !== trip.end) current = { trip, stop };
}
