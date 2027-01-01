"use client";

import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { ensureKit, getKitState, getServerKitState, subscribeKit } from "@/lib/kit/kit";
import { EMPTY_LINES, SERVER_SNAPSHOT, getGame } from "@/lib/maze/game";
import { FARM_SERVER_VIEW, getFarm } from "@/lib/farm/store";
import { MAIL_SERVER_VIEW, getMail, type MailView } from "@/lib/mail/store";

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

/* ── Mail AI ── */

const subMail = (fn: () => void) => getMail().subscribe(fn);

/**
 * Satu bagian dari ban berjalan Mail AI. Keadaannya berganti tiap kata yang dibaca, jadi ambil secukupnya: `pick` harus mengembalikan nilai sederhana atau objek yang sudah ada di MailView.
 */
export function useMail<T>(pick: (v: MailView) => T): T {
  return useSyncExternalStore(
    subMail,
    () => pick(getMail().getSnapshot()),
    () => pick(MAIL_SERVER_VIEW),
  );
}

/**
 * Kemajuan gulir 0..1 melewati elemen yang lebih tinggi dari layar (isinya `sticky`): 0 saat tepi
 * atasnya menyentuh atas layar, 1 saat tepi bawahnya menyentuh bawah layar. `fn` dipanggil sekali saat
 * dipasang, lalu setiap kali nilainya berubah; tulis hasilnya langsung ke DOM atau canvas, bukan ke state.
 */
export function useScrub(ref: RefObject<HTMLElement | null>, fn: (progress: number) => void) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = -1;
    const read = () => {
      const box = el.getBoundingClientRect();
      const room = box.height - window.innerHeight;
      const p = room > 0 ? Math.min(1, Math.max(0, -box.top / room)) : box.top < 0 ? 1 : 0;
      if (p === last) return;
      last = p;
      latest.current(p);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read, { passive: true });
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [ref]);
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
