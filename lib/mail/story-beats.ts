/** Jadwal cerita surat (story.ts), terpisah dari gambarnya supaya kanvasnya tetap bisa dimuat belakangan. */
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** 0..1 di antara dua titik waktu */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a), 0, 1);

/** Kapan tiap bagian terjadi, sebagai bagian dari panjang gulir. */
export const T = {
  toRead: [0.05, 0.14],
  read: [0.14, 0.42],
  toWeigh: [0.42, 0.5],
  weigh: [0.5, 0.64],
  stamp: 0.66,
  toSort: [0.7, 0.8],
  drop: [0.8, 0.86],
  sort: [0.8, 0.96],
} as const;
/** gambar diam untuk reduced motion: suratnya baru dicap di timbangan */
export const STILL_AT = 0.68;
/** batas antar keterangan: antrian, baca, timbang, pilah */
const CHAPTERS = [0, 0.12, 0.45, 0.72, 1];

export type Beat = {
  /** keterangan yang sedang berlaku, 0..3 */
  chapter: number;
  /** kata yang sudah dibaca */
  read: number;
  stamped: boolean;
};
export function beatAt(p: number, words: number): Beat {
  const chapter = CHAPTERS.findLastIndex((at, i) => i < 4 && p >= at);
  return { chapter: Math.max(0, chapter), read: p < T.read[0] ? 0 : Math.min(words, 1 + Math.floor(seg(p, ...T.read) * words)), stamped: p >= T.stamp };
}
/** Kemajuan di dalam satu keterangan, 0..1. */
export const chapterProgress = (p: number, i: number) => seg(p, CHAPTERS[i], CHAPTERS[i + 1]);
