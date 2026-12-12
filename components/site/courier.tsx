"use client";

import { useEffect, useRef } from "react";
import { Bot } from "@/components/kit/bot";
import { onTick } from "@/lib/kit/ticker";
import { onTrip, tripProgress, type Trip } from "@/lib/site/journey";

/** Robot berhenti sedikit di atas tempatnya; sisanya animasi mendarat di ProjectTitle. */
const LAND_FROM = 0.35;

/**
 * Robot yang diklik di hero ikut berjalan ke section-nya: posisinya mengikuti kemajuan gulir
 * (bukan waktu), jadi selalu pas dengan halaman dan berhenti bersama bila gulir disela.
 */
export function Courier() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let unsub: (() => void) | null = null;

    const place = (trip: Trip) => {
      const { from, to } = trip;
      if (!from || !to) return;
      const p = tripProgress(trip);
      const q = 1 - p;
      // lengkung Bezier: turun ke tengah layar dulu, baru naik ke judul
      const midX = (from.left + to.left) / 2;
      const midY = Math.max(from.top, window.innerHeight * 0.56);
      const endY = to.top - to.width * LAND_FROM;
      const size = from.width + (to.width - from.width) * p;
      const x = q * q * from.left + 2 * q * p * midX + p * p * to.left;
      const y = q * q * from.top + 2 * q * p * midY + p * p * endY;
      // piksel robot tetap bulat di layar perangkat: mengecil per langkah, tidak pernah buram
      const dpr = window.devicePixelRatio || 1;
      el.style.setProperty("--u", `${Math.max(1, Math.round((size / 16) * dpr)) / dpr}px`);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };
    const stop = () => {
      unsub?.();
      unsub = null;
      delete el.dataset.who;
    };

    const off = onTrip((phase, trip) => {
      stop();
      if (phase !== "start" || !trip.from || !trip.to) return;
      place(trip);
      el.dataset.who = trip.project;
      unsub = onTick(() => place(trip));
    });
    return () => {
      off();
      stop();
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      className="group/courier pointer-events-none fixed top-0 left-0 z-50 hidden data-who:block"
    >
      <Bot name="maze" pose="walk" className="hidden group-data-[who=maze]/courier:block" />
      <Bot name="farm" pose="walk" className="hidden group-data-[who=farm]/courier:block" />
    </div>
  );
}
