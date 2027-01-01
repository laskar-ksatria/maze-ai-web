import { ViewTransition, type ReactNode } from "react";
import type { Project } from "@/lib/site/robots";

/** Halaman baru disapu masuk oleh garis dither; arahnya dari tipe transisi link-nya. */
const ENTER = { dive: "wipe-rise", east: "wipe-west", west: "wipe-east", home: "wipe-fall", default: "none" };
/** Halaman lama diam di bawahnya, sedikit terdorong searah sapuan. */
const LEAVE = { dive: "under-rise", east: "under-west", west: "under-east", home: "under-fall", default: "none" };

/**
 * Pembungkus isi tiap halaman. Dipasang di page.tsx, bukan di layout: layout tidak berganti saat
 * navigasi, jadi enter/exit tidak pernah terjadi di sana. Tombol Back browser tidak membawa tipe, jadi
 * langsung berganti tanpa animasi.
 */
export function PageWipe({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={ENTER} exit={LEAVE} default="none">
      <div data-page>{children}</div>
    </ViewTransition>
  );
}

/**
 * Robot yang sama di dua halaman: browser menggerakkannya dari tempat lama ke tempat baru.
 * Hanya boleh ada satu per robot di tiap halaman; `off` untuk kembarannya yang tidak ikut berjalan.
 */
export function Traveller({ robot, off = false, children }: { robot: Project; off?: boolean; children: ReactNode }) {
  // key: nama berpindah ke kembarannya lewat pasang-lepas. Mengganti `name` saja membuat kedua elemen sempat
  // memegang nama yang sama di satu commit, dan transisinya dibatalkan.
  return (
    <ViewTransition key={off ? "off" : "on"} name={off ? undefined : `bot-${robot}`} share="bot-walk" default="none">
      {children}
    </ViewTransition>
  );
}
