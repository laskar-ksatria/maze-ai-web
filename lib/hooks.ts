"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ensureKit, getKitState, getServerKitState, subscribeKit } from "@/lib/kit/kit";
import { EMPTY_LINES, SERVER_SNAPSHOT, getSim } from "@/lib/maze/sim";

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

const subSim = (fn: () => void) => getSim().subscribe(fn);
const snapSim = () => getSim().getSnapshot();
const serverSnap = () => SERVER_SNAPSHOT;

export function useSimSnapshot() {
  return useSyncExternalStore(subSim, snapSim, serverSnap);
}

const subLog = (fn: () => void) => getSim().subscribeLog(fn);
const linesSim = () => getSim().getLines();
const serverLines = () => EMPTY_LINES;

export function useSimLog() {
  return useSyncExternalStore(subLog, linesSim, serverLines);
}

const statusSim = () => getSim().status;
const serverStatus = () => SERVER_SNAPSHOT.status;

/** Hanya status run (idle/running/done); tidak re-render tiap langkah. */
export function useSimStatus() {
  return useSyncExternalStore(subSim, statusSim, serverStatus);
}

const errorSim = () => getSim().error;
const serverError = () => null;

/** Alasan gagal mengambil labirin (null bila tidak ada error). */
export function useSimError() {
  return useSyncExternalStore(subSim, errorSim, serverError);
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
