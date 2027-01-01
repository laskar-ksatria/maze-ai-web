import type { Metadata, Viewport } from "next";
import { DemoControls, PlayResetButtons } from "@/components/demo/demo-controls";
import { MazeStory } from "@/components/demo/maze-story";
import { MazeView } from "@/components/demo/maze-view";
import { MotionDirector } from "@/components/site/motion-director";
import { NextRobot } from "@/components/site/next-robot";
import { PageWipe } from "@/components/site/page-wipe";
import { ProjectTitle } from "@/components/site/project-title";
import { SiteFooter } from "@/components/site/site-footer";
import { ThumbBar } from "@/components/site/thumb-bar";

export const metadata: Metadata = {
  title: "Maze AI",
  description:
    "Watch a small AI model steer a robot out of a maze it can't see. It only knows the cells next to it, so it maps every corridor as it goes.",
};
export const viewport: Viewport = { themeColor: "#0d0f14" };

/**
 * Halaman Maze AI, sisi malam. Judul, kontrol, dan kedua layar muat dalam satu layar laptop; di layar
 * yang pendek (≤54rem) judul dan jaraknya lebih ringkas supaya labirinnya tetap utuh.
 */
export default function MazePage() {
  return (
    <PageWipe>
      <main id="main" tabIndex={-1} className="relative isolate bg-night outline-none">
        {/* kertas blueprint samar, seperti labirin bawah tanah di landing */}
        <div
          aria-hidden
          className="bg-grid absolute inset-x-0 top-0 -z-10 h-[44rem] [mask-image:linear-gradient(to_bottom,black,transparent)]"
        />
        <div className="mx-auto flex w-full max-w-site flex-col gap-6 px-4 pt-[calc(env(safe-area-inset-top)+5.5rem)] pb-16 sm:px-6 lg:px-8 lg:pb-24 [@media(min-width:64rem)_and_(max-height:54rem)]:gap-4 [@media(min-width:64rem)_and_(max-height:54rem)]:pt-20">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <ProjectTitle project="maze" id="maze-title" className="text-amber [--drop:var(--color-rust)] [@media(min-width:64rem)_and_(max-height:54rem)]:text-[4rem]" />
            <p className="max-w-[56ch] text-base leading-relaxed text-pretty lg:pb-1">
              A small AI model steers this robot through a maze it can&apos;t see. It thinks out loud, one cell at a time,
              until it finds the exit.
            </p>
          </div>
          <DemoControls />
          <MazeView />
        </div>
        <MazeStory />
      </main>
      <NextRobot after="maze" />
      <SiteFooter slim />
      <ThumbBar>
        <PlayResetButtons reveal />
      </ThumbBar>
      <MotionDirector />
    </PageWipe>
  );
}
