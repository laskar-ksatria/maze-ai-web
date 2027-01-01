/** Pembuat pemandangan. Dimuat dinamis: seluruh pixel art landing dan ajakan ada di chunk ini, bukan di first paint. */
import { loadKit } from "@/lib/kit/kit";
import { Panorama } from "@/lib/scene/panorama";
import { AlcyoneWorld } from "@/lib/scene/world-alcyone";
import { FarmWorld } from "@/lib/scene/world-farm";
import { MailWorld } from "@/lib/scene/world-mail";
import { MazeWorld } from "@/lib/scene/world-maze";
import type { World } from "@/lib/scene/world";
import type { Project } from "@/lib/site/robots";

export { Stage } from "@/lib/scene/world";

/** Gerbang labirin butuh kit gambar (tile tembok dan lantainya). */
export async function makeWorld(project: Project): Promise<World> {
  if (project === "farm") return new FarmWorld();
  if (project === "mail") return new MailWorld();
  const kit = await loadKit();
  return project === "maze" ? new MazeWorld(kit) : new AlcyoneWorld(kit);
}

export const makePanorama = async (ctx: CanvasRenderingContext2D) => new Panorama(ctx, await loadKit());
