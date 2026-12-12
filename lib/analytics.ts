import { sendGTMEvent } from "@next/third-parties/google";
import type { Project } from "@/lib/site/journey";

/**
 * Event untuk Google Tag Manager. Nama event dan parameternya muncul di GTM sebagai
 * Custom Event + Data Layer Variable. Tidak ada data pribadi di sini.
 */
export type AnalyticsEvent = {
  /** robot atau tab proyek dipilih */
  project_select: { project: Project; source: "hero" | "dock" | "footer" };
  /** section dilihat ≥1,5 detik, sekali per kunjungan (satu URL, jadi tidak ada page view per proyek) */
  project_view: { project: Project };
  maze_generate: { difficulty: string };
  maze_play: { difficulty: string; mode: string };
  maze_result: { result: string; steps: number; difficulty: string; mode: string };
  panel_open: { panel: "maze_logs" | "farm_ai_view" | "farm_logs" };
};

/** Tanpa GTM_ID event hanya mengantre di window.dataLayer dan tidak dikirim ke mana pun. */
export function track<K extends keyof AnalyticsEvent>(event: K, params: AnalyticsEvent[K]) {
  sendGTMEvent({ event, ...params });
}
