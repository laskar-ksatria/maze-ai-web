"use client";

import { useEffect } from "react";
import { setLenis } from "@/lib/site/journey";

/**
 * Gulir halus (Lenis) dan koreografi scroll seluruh halaman, berbasis atribut data:
 *   [data-reveal]  naik + muncul, di-batch per baris
 *   [data-jump]    huruf melompat masuk satu per satu
 *   [data-crt]     layar labirin menyala seperti CRT
 *   [data-grow]    peta kebun tumbuh dari bawah ke atas, per langkah pixel
 *   [data-drift]   bergeser ke tempatnya mengikuti gulir, mulai sejauh nilainya (% tinggi sendiri)
 *   [data-type]    teks diketik huruf demi huruf
 *
 * GSAP dan Lenis dimuat dinamis setelah hidrasi supaya tidak membebani first paint. Semuanya
 * hanya aktif bila pengguna tidak memilih reduced motion.
 */
export function MotionDirector() {
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // hanya roda mouse/trackpad yang dihaluskan; sentuhan tetap gulir asli perangkat
        const lenis = new Lenis({
          lerp: 0.14,
          // popup terbuka mengunci halaman: biarkan popup menggulir isinya sendiri
          virtualScroll: () => !document.body.hasAttribute("data-scroll-locked"),
        });
        setLenis(lenis);
        lenis.on("scroll", ScrollTrigger.update);
        const raf = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(raf);
        gsap.ticker.lagSmoothing(0);

        const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
        const q = (sel: string) => gsap.utils.toArray<HTMLElement>(sel).filter(below);

        const reveal = q("[data-reveal]");
        if (reveal.length) {
          gsap.set(reveal, { autoAlpha: 0, y: 24 });
          ScrollTrigger.batch(reveal, {
            start: "top 90%",
            once: true,
            onEnter: (els) =>
              gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.7, ease: "expo.out", stagger: 0.07, overwrite: true, clearProps: "all" }),
          });
        }

        for (const el of q("[data-jump]")) {
          gsap.fromTo(
            el.children,
            { yPercent: 70, autoAlpha: 0 },
            {
              yPercent: 0,
              autoAlpha: 1,
              duration: 0.45,
              ease: "steps(5)",
              stagger: 0.09,
              clearProps: "all",
              scrollTrigger: { trigger: el, start: "top 95%", once: true },
            },
          );
        }

        for (const el of q("[data-crt]")) {
          gsap
            // pemicunya induk: layar ini sendiri sedang dipipihkan, jadi posisinya tidak bisa jadi acuan
            .timeline({ scrollTrigger: { trigger: el.parentElement, start: "top 85%", once: true } })
            .fromTo(
              el,
              { scaleX: 0.6, scaleY: 0.012, autoAlpha: 0, filter: "brightness(2.4)" },
              { scaleX: 1, autoAlpha: 1, duration: 0.22, ease: "power2.out" },
            )
            .to(el, { scaleY: 1, duration: 0.5, ease: "expo.out" })
            .to(el, { filter: "brightness(1)", duration: 0.35, ease: "power1.out", clearProps: "all" }, "-=0.2");
        }

        for (const el of q("[data-grow]")) {
          gsap.fromTo(
            el,
            { clipPath: "inset(100% -2% -2% -2%)" },
            {
              clipPath: "inset(-2% -2% -2% -2%)",
              duration: 0.9,
              ease: "steps(15)",
              clearProps: "clipPath",
              scrollTrigger: { trigger: el, start: "top 82%", once: true },
            },
          );
        }

        for (const el of gsap.utils.toArray<HTMLElement>("[data-drift]")) {
          gsap.fromTo(
            el,
            { yPercent: Number(el.dataset.drift) },
            {
              yPercent: 0,
              ease: "none",
              scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "center 45%", scrub: true },
            },
          );
        }

        for (const el of q("[data-type]")) {
          const chars = Array.from(el.querySelectorAll<HTMLElement>("[data-char]"));
          gsap.set(chars, { autoAlpha: 0 });
          gsap.to(chars, {
            autoAlpha: 1,
            duration: 0.01,
            stagger: 0.045,
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        }

        // font atau kanvas yang terlambat bisa menggeser posisi trigger
        const refresh = () => ScrollTrigger.refresh();
        window.addEventListener("load", refresh, { once: true });
        // tombol Back: browser mengembalikan posisi gulir, jadi luncuran yang tersisa harus berhenti
        const halt = () => lenis.reset();
        window.addEventListener("popstate", halt);

        return () => {
          window.removeEventListener("load", refresh);
          window.removeEventListener("popstate", halt);
          gsap.ticker.remove(raf);
          setLenis(null);
          lenis.destroy();
        };
      });
      cleanup = () => mm.revert();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}
