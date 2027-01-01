import type { Project } from "@/lib/site/robots";

/**
 * Satu dunia selebar layar (ajakan di akhir halaman robot): tempat robotnya, sebagai bagian lebar layar,
 * dan sisi teksnya yang selalu berlawanan. HP: robot di tengah bawah, teks di atas.
 */
export const SOLO: Record<Project, { at: number; place: string; side: string }> = {
  maze: { at: 0.7, place: "cols:left-[70%]", side: "cols:mr-auto" },
  alcyone: { at: 0.7, place: "cols:left-[70%]", side: "cols:mr-auto" },
  mail: { at: 0.3, place: "cols:left-[30%]", side: "cols:ml-auto" },
  farm: { at: 0.7, place: "cols:left-[70%]", side: "cols:mr-auto" },
};

/** Tema dan warna teks di atas langitnya; `fill` = warna sementara sebelum canvas siap. */
export const SKY: Record<Project, { text: string; word: string; fill: string }> = {
  maze: { text: "text-sand", word: "text-amber [--drop:var(--color-rust)]", fill: "bg-night" },
  alcyone: { text: "bedtime", word: "text-brim [--drop:var(--color-bonnet)]", fill: "bg-navy" },
  mail: { text: "day mail text-letter", word: "text-letter [--drop:var(--color-stamp)]", fill: "bg-twilight" },
  farm: { text: "day", word: "text-bark [--drop:var(--color-straw)]", fill: "bg-ice" },
};
