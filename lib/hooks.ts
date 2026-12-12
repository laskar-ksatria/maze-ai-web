"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ensureKit, getKitState, getServerKitState, subscribeKit } from "@/lib/kit/kit";
import { EMPTY_LINES, SERVER_SNAPSHOT, getGame } from "@/lib/maze/game";
import { FARM_SERVER_VIEW, getFarm } from "@/lib/farm/store";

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
const serverFarm = () => FARM_SERVER_VIEW;

/** Kebun yang sedang disiarkan backend, diperbarui setiap ada event. */
export function useFarm() {
  return useSyncExternalStore(subFarm, snapFarm, serverFarm);
}

const asleepFarm = () => getFarm().getSnapshot().robot.inside;

/** true selama robot petani tidur di rumah; hanya re-render saat ia masuk atau keluar. */
export function useFarmerAsleep() {
  return useSyncExternalStore(subFarm, asleepFarm, () => false);
}

function subscribeScroll(fn: () => void) {
  window.addEventListener("scroll", fn, { passive: true });
  window.addEventListener("resize", fn, { passive: true });
  return () => {
    window.removeEventListener("scroll", fn);
    window.removeEventListener("resize", fn);
  };
}

export type Section = "hero" | "maze" | "farm" | "footer";
const topOf = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;

/** Section yang sedang mengisi sebagian besar layar, dihitung dari bawah ke atas. */
function sectionNow(): Section {
  const vh = window.innerHeight;
  if (topOf("credit") < vh * 0.6) return "footer";
  if (topOf("farm") < vh * 0.5) return "farm";
  if (topOf("demo") < vh * 0.6) return "maze";
  return "hero";
}

/** Section aktif (dipakai dock navigasi dan bar aksi mobile). Server: hero. */
export function useSection() {
  return useSyncExternalStore(subscribeScroll, sectionNow, (): Section => "hero");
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
