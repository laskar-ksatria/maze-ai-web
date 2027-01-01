"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useReducedMotion } from "@/lib/hooks";
import { getMail } from "@/lib/mail/store";
import type { Mailroom } from "@/lib/mail/room";

/** Stream ditutup setelah sekian lama tidak dilihat; tanpa penonton, ban di server berhenti. */
const AWAY_MS = 20_000;

/**
 * Menyambung ke ban hanya selama section #mail dilihat dan tab-nya aktif, seperti FarmDriver: setiap
 * penonton membuat server terus memanggil model. Tidak merender apa pun.
 */
export function MailDriver() {
  const reduce = useReducedMotion();
  useEffect(() => {
    getMail().still = reduce;
  }, [reduce]);

  useEffect(() => {
    const el = document.getElementById("mail");
    if (!el) return;
    const mail = getMail();
    let near = false;
    let unsub: (() => void) | null = null;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(leaving);
      if (near && !document.hidden) mail.open();
      else leaving = setTimeout(() => mail.close(), AWAY_MS);
      if (near) unsub ??= onTick(() => mail.advance(), { pre: true });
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
      mail.close();
    };
  }, []);
  return null;
}

/** Ruangan yang sedang tampil, untuk surat pengunjung yang terbang dari meja ke ban. */
let shown: { spot: (i: number) => DOMRect; hold: (id: string, ms: number) => void; card: string } | null = null;

const FLIGHT_MS = 760;

/**
 * Surat yang baru dikirim terbang ke tempatnya di antrian, jadi jelas ke mana pesannya pergi.
 * `from` = titik berangkat di layar; `delay` menunggu drawer menutup.
 */
export function flyToBelt(id: string, position: number, from: () => { x: number; y: number }, delay = 0) {
  if (!shown || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  shown.hold(id, delay + FLIGHT_MS);
  setTimeout(() => {
    if (!shown) return;
    const to = shown.spot(position - 1);
    const a = from();
    const dx = a.x - (to.left + to.width / 2);
    const dy = a.y - (to.top + to.height / 2);
    const img = document.createElement("img");
    img.src = shown.card;
    img.alt = "";
    img.className = "pixelated pointer-events-none fixed z-50";
    Object.assign(img.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
    document.body.append(img);
    img
      .animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(2.6) rotate(-6deg)`, opacity: 0 },
          { opacity: 1, offset: 0.14 },
          { transform: `translate(${dx * 0.4}px, ${dy * 0.35 - 70}px) scale(1.7) rotate(5deg)`, offset: 0.56 },
          { transform: "none", opacity: 1 },
        ],
        { duration: FLIGHT_MS, easing: "cubic-bezier(0.45, 0, 0.35, 1)" },
      )
      .finished.finally(() => img.remove());
  }, delay);
}

function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}

/**
 * Ruang sortir selebar layar. `children` = monitor, elemen DOM yang tergantung di atas mesin;
 * posisinya diukur supaya tabung, lemari, dan pemindai di canvas mengikutinya.
 */
export function MailRoom({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    const monitor = el?.querySelector("[data-monitor]");
    if (!el || !cv || !ctx || !monitor) return;
    const mail = getMail();
    let dead = false;
    let room: Mailroom | null = null;
    let s = 2;
    let w = 0;
    let h = 0;
    let visible = false;
    let unsub: (() => void) | null = null;

    const layout = () => {
      if (!room) return;
      s = parseFloat(getComputedStyle(el).getPropertyValue("--s")) || 2;
      const b = el.getBoundingClientRect();
      const m = monitor.getBoundingClientRect();
      w = Math.ceil(b.width / s);
      h = Math.round(b.height / s);
      cv.width = w;
      cv.height = h;
      cv.style.width = `${w * s}px`;
      cv.style.height = `${h * s}px`;
      const at = (v: number) => Math.round(v / s);
      room.layout({ w, h, monitor: { x0: at(m.left - b.left), y0: at(m.top - b.top), x1: at(m.right - b.left), y1: at(m.bottom - b.top) } });
      const ready = room;
      shown = {
        card: ready.postcard(),
        hold: (id, ms) => ready.hold(id, ms),
        spot: (i) => {
          const p = ready.slot(i);
          const r = el.getBoundingClientRect();
          // tempat yang di luar layar (antrian panjang, layar sempit): mendarat di tepi kiri
          return new DOMRect(r.left + Math.max(-10, p.x) * s, r.top + p.y * s, 26 * s, 18 * s);
        },
      };
    };
    const frame = (dt: number, clock: number) => {
      room?.draw(ctx, dt, clock, { ...mail.getSnapshot(), ...mail.moment(), still: reduce });
    };

    const io = new IntersectionObserver(
      async ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          unsub?.();
          unsub = null;
          return;
        }
        if (!room) {
          const [{ Mailroom }, faces] = await Promise.all([import("@/lib/mail/room"), loadImage("/assets/postman-room.png")]);
          if (dead || room) return;
          room = new Mailroom(faces);
          layout();
          el.dataset.ready = "";
        }
        if (visible) unsub ??= onTick(frame);
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      if (!room || (Math.ceil(el.clientWidth / s) === w && Math.round(el.clientHeight / s) === h)) return;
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
      shown = null;
      delete el.dataset.ready;
    };
  }, [reduce]);

  return (
    <div ref={box} className={cn("group/room relative isolate overflow-hidden", className)}>
      {/* warna dasar sebelum canvas siap; dindingnya tembus pandang, jadi ini dilepas begitu canvas tampil */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-20 h-[calc(67*var(--s))] bg-wainscot group-data-ready/room:hidden">
        <i className="absolute inset-x-0 bottom-0 h-[calc(35*var(--s))] bg-tile" />
        <i className="absolute inset-x-0 bottom-[calc(10*var(--s))] h-[calc(18*var(--s))] bg-inkpad" />
      </div>
      <canvas
        ref={canvas}
        role="img"
        aria-label="The sorting room: letters ride a conveyor belt into a scanner. Safe ones go up a glass tube to the inbox, spam drops into a shredder."
        className="pixelated pointer-events-none absolute top-0 left-0 -z-10 block"
      />
      {children}
    </div>
  );
}
