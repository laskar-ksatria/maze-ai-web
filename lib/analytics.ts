import { sendGTMEvent } from "@next/third-parties/google";
import type { Project } from "@/lib/site/robots";

/**
 * Event untuk Google Tag Manager. Nama event dan parameternya muncul di GTM sebagai
 * Custom Event + Data Layer Variable. Tidak ada data pribadi di sini.
 */
export type AnalyticsEvent = {
  /** robot dipilih: landing, tab navigasi, atau ajakan di akhir halaman */
  project_select: { project: Project; source: "hero" | "dock" | "next" };
  /** halaman robot dilihat ≥1,5 detik, sekali per kunjungan */
  project_view: { project: Project };
  maze_generate: { difficulty: string };
  maze_play: { difficulty: string };
  maze_result: { result: string; steps: number; difficulty: string };
  panel_open: { panel: "maze_logs" | "farm_ai_view" | "farm_logs" | "mail_ai_view" | "mail_logs" | "mail_write" };
  /** pesan terkirim ke antrian; isinya tidak pernah ikut */
  mail_send: { length: number };
  mail_cancel: Record<string, never>;
};

/** Tanpa GTM_ID event hanya mengantre di window.dataLayer dan tidak dikirim ke mana pun. */
export function track<K extends keyof AnalyticsEvent>(event: K, params: AnalyticsEvent[K]) {
  sendGTMEvent({ event, ...params });
}
