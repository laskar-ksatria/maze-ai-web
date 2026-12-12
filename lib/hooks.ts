"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ensureKit, getKitState, getServerKitState, subscribeKit } from "@/lib/kit/kit";
import { EMPTY_LINES, SERVER_SNAPSHOT, getGame } from "@/lib/maze/game";
import { FARM_SERVER_SNAPSHOT, getFarm } from "@/lib/farm/sim";

const REDUCE = "(prefers-reduced-motion: reduce)";

function subscribeReduce(fn: () => void) {
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduce,
    () => window.matchMedia(REDUCE).matches,
    () => false,
  );
}

export function useKit() {
  const state = useSyncExternalStore(subscribeKit, getKitState, getServerKitState);
  useEffect(() => {
    ensureKit();
  }, []);
  return state;
}

const subGame = (fn: () => void) => getGame().subscribe(fn);
const snapGame = () => getGame().getSnapshot();
const serverSnap = () => SERVER_SNAPSHOT;

export function useGameSnapshot() {
  return useSyncExternalStore(subGame, snapGame, serverSnap);
}

const subLog = (fn: () => void) => getGame().subscribeLog(fn);
const linesGame = () => getGame().getLines();
const serverLines = () => EMPTY_LINES;

export function useGameLog() {
  return useSyncExternalStore(subLog, linesGame, serverLines);
}

const statusGame = () => getGame().status;
const serverStatus = () => SERVER_SNAPSHOT.status;

/** Hanya status game; tidak re-render tiap langkah. */
export function useGameStatus() {
  return useSyncExternalStore(subGame, statusGame, serverStatus);
}

const problemGame = () => getGame().getProblem();
const resultGame = () => getGame().getResult();
const none = () => null;

/** Judul + pesan error yang sedang ditampilkan (null bila tidak ada). */
export function useGameProblem() {
  return useSyncExternalStore(subGame, problemGame, none);
}

/** Hasil game terakhir (event `end`), null sebelum selesai. */
export function useGameResult() {
  return useSyncExternalStore(subGame, resultGame, none);
}

/* ── Farm AI ── */

const subFarm = (fn: () => void) => getFarm().subscribe(fn);
const snapFarm = () => getFarm().getSnapshot();
const serverFarm = () => FARM_SERVER_SNAPSHOT;

/** Status kebun, diperbarui ±5× per detik selama section terlihat. */
export function useFarm() {
  return useSyncExternalStore(subFarm, snapFarm, serverFarm);
}

function subscribeScroll(fn: () => void) {
  window.addEventListener("scroll", fn, { passive: true });
  window.addEventListener("resize", fn, { passive: true });
  return () => {
    window.removeEventListener("scroll", fn);
    window.removeEventListener("resize", fn);
  };
}
const farmActive = () => {
  const el = document.getElementById("farm");
  return !!el && el.getBoundingClientRect().top < window.innerHeight / 2;
};

/** true begitu section Farm AI melewati tengah layar (dipakai bar aksi mobile). */
export function useFarmActive() {
  return useSyncExternalStore(subscribeScroll, farmActive, () => false);
}

const DESKTOP = "(min-width: 768px)";
function subscribeDesktop(fn: () => void) {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** true di md ke atas. Server merender versi mobile dulu (mobile-first). */
export function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}
