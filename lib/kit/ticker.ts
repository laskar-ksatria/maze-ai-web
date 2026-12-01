/**
 * Satu requestAnimationFrame untuk seluruh halaman. Komponen mendaftar
 * hanya saat terlihat; loop berhenti sendiri ketika tidak ada pendengar.
 * Pendengar "pre" (mis. simulasi) jalan lebih dulu, baru yang menggambar.
 */

export type TickFn = (dt: number, clock: number) => void;

const pre = new Set<TickFn>();
const subs = new Set<TickFn>();
let raf = 0;
let last = 0;
let clock = 0;

function loop(now: number) {
  const dt = last ? Math.min(100, now - last) : 16;
  last = now;
  clock += dt;
  for (const fn of pre) fn(dt, clock);
  for (const fn of subs) fn(dt, clock);
  if (pre.size || subs.size) {
    raf = requestAnimationFrame(loop);
  } else {
    raf = 0;
    last = 0;
  }
}

export function onTick(fn: TickFn, opts?: { pre?: boolean }) {
  const set = opts?.pre ? pre : subs;
  set.add(fn);
  if (!raf) raf = requestAnimationFrame(loop);
  return () => {
    set.delete(fn);
  };
}

export function getClock() {
  return clock;
}
