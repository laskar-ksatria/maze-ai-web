/**
 * Gulir halus ke satu elemen dengan durasi sesuai jarak. Selalu bisa disela: begitu pengunjung
 * menggulir, menyentuh, atau menekan tombol sendiri, gulir otomatis berhenti.
 */
import type Lenis from "lenis";

let lenis: Lenis | null = null;
export const setLenis = (l: Lenis | null) => {
  lenis = l;
};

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

export function glideTo(el: HTMLElement) {
  settle(el);
  travel(restingScroll(el));
}

/** Menggulir secukupnya sampai tepi bawah elemen terlihat. Fokus tidak berpindah. */
export function revealEnd(el: Element, gap = 16) {
  const view = window.visualViewport;
  const hidden = el.getBoundingClientRect().bottom + gap - (view ? view.offsetTop + view.height : window.innerHeight);
  if (hidden > 2) travel(Math.round(window.scrollY + hidden));
}

function travel(end: number) {
  const distance = Math.abs(end - window.scrollY);
  if (reduced() || distance < 2) {
    window.scrollTo({ top: end, behavior: "instant" });
    return;
  }
  // ±1 layar = 1,1 dtk; jarak jauh tidak bertambah lama secara linear
  const duration = Math.min(2, 0.75 + 0.36 * Math.sqrt(distance / window.innerHeight) + distance / 9000);
  // tanpa Lenis (belum termuat): gulir halus bawaan browser, yang sudah bisa disela sendiri
  if (!lenis) return window.scrollTo({ top: end, behavior: "smooth" });

  // roda mouse sudah disela Lenis sendiri
  const halt = () => {
    lenis?.reset();
    off();
  };
  const off = () => {
    window.removeEventListener("pointerdown", halt);
    window.removeEventListener("keydown", halt);
  };
  window.addEventListener("pointerdown", halt, { passive: true });
  window.addEventListener("keydown", halt);
  lenis.scrollTo(end, { duration, easing: easeInOut, force: true, onComplete: off });
}
