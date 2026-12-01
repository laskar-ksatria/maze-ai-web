"use client";

import { useEffect } from "react";

/**
 * Koreografi scroll untuk seluruh halaman, berbasis atribut data:
 *   [data-reveal]   naik + muncul, di-batch per baris
 *   [data-scramble] teks eyebrow "di-decode" seperti terminal
 *   [data-wipe]     judul tersingkap kiri→kanan dalam langkah pixel
 *   [data-crt]      layar menyala seperti CRT
 *   [data-pop]      anak-anaknya muncul berurutan dari pojok (grid stagger)
 *   [data-jump]     huruf melompat masuk
 *   [data-parallax] bergeser pelan saat hero di-scroll
 *
 * GSAP dimuat dinamis setelah hidrasi supaya tidak membebani first paint.
 * Semua hanya aktif bila pengguna tidak memilih reduced motion.
 */
export function MotionDirector() {
  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const [{ gsap }, { ScrollTrigger }, { ScrambleTextPlugin }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("gsap/ScrambleTextPlugin"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);
      const root = document.getElementById("main");
      if (!root) return;

      const ctx = gsap.context(() => {
        const mm = gsap.matchMedia();
        mm.add("(prefers-reduced-motion: no-preference)", () => {
          const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
          const q = <T extends Element = HTMLElement>(sel: string) =>
            gsap.utils.toArray<T>(sel, root).filter(below);

          const reveal = q("[data-reveal]");
          if (reveal.length) gsap.set(reveal, { autoAlpha: 0, y: 28 });
          if (reveal.length) ScrollTrigger.batch(reveal, {
            start: "top 90%",
            once: true,
            onEnter: (els) =>
              gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.7, ease: "expo.out", stagger: 0.07, overwrite: true }),
          });

          for (const el of q("[data-scramble]")) {
            const text = el.textContent ?? "";
            ScrollTrigger.create({
              trigger: el,
              start: "top 92%",
              once: true,
              onEnter: () =>
                gsap.to(el, {
                  duration: 0.9,
                  scrambleText: { text, chars: "01#<>/*+=", revealDelay: 0.15, speed: 0.7 },
                }),
            });
          }

          for (const el of q("[data-wipe]")) {
            gsap.fromTo(
              el,
              { clipPath: "inset(0 100% 0 0)" },
              {
                clipPath: "inset(0 0% 0 0)",
                duration: 0.7,
                ease: "steps(10)",
                scrollTrigger: { trigger: el, start: "top 90%", once: true },
              },
            );
          }

          for (const el of q("[data-crt]")) {
            gsap
              .timeline({ scrollTrigger: { trigger: el, start: "top 85%", once: true } })
              .fromTo(
                el,
                { scaleX: 0.6, scaleY: 0.012, autoAlpha: 0, filter: "brightness(2.4)" },
                { scaleX: 1, autoAlpha: 1, duration: 0.22, ease: "power2.out" },
              )
              .to(el, { scaleY: 1, duration: 0.5, ease: "expo.out" })
              .to(el, { filter: "brightness(1)", duration: 0.35, ease: "power1.out", clearProps: "filter" }, "-=0.2");
          }

          for (const el of q("[data-pop]")) {
            const kids = Array.from(el.children);
            gsap.fromTo(
              kids,
              { autoAlpha: 0, scale: 0.6 },
              {
                autoAlpha: 1,
                scale: 1,
                duration: 0.4,
                ease: "steps(4)",
                stagger: { each: 0.045, grid: "auto", from: "start" },
                scrollTrigger: { trigger: el, start: "top 88%", once: true },
              },
            );
          }

          for (const el of q("[data-jump]")) {
            gsap.fromTo(
              el.children,
              { yPercent: 70, autoAlpha: 0 },
              {
                yPercent: 0,
                autoAlpha: 1,
                duration: 0.5,
                ease: "steps(5)",
                stagger: 0.06,
                scrollTrigger: { trigger: el, start: "top 95%", once: true },
              },
            );
          }

          for (const el of gsap.utils.toArray<HTMLElement>("[data-parallax]", root)) {
            gsap.to(el, {
              yPercent: -14,
              ease: "none",
              scrollTrigger: { trigger: el.closest("header") ?? el, start: "top top", end: "bottom top", scrub: 0.4 },
            });
          }
        });
        return () => mm.revert();
      }, root);

      // gambar/font yang terlambat bisa menggeser posisi trigger
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh, { once: true });
      cleanup = () => {
        window.removeEventListener("load", refresh);
        ctx.revert();
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}
