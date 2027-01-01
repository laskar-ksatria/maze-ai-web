import type { Metadata, Viewport } from "next";
import { FarmButtons, FarmClock } from "@/components/farm/farm-controls";
import { FarmSky } from "@/components/farm/farm-sky";
import { FarmStory } from "@/components/farm/farm-story";
import { FarmCards, FarmDriver, FarmWorld } from "@/components/farm/farm-view";
import { MotionDirector } from "@/components/site/motion-director";
import { NextRobot } from "@/components/site/next-robot";
import { PageWipe } from "@/components/site/page-wipe";
import { ProjectTitle } from "@/components/site/project-title";
import { SiteFooter } from "@/components/site/site-footer";
import { ThumbBar } from "@/components/site/thumb-bar";

export const metadata: Metadata = {
  title: "Farm AI",
  description:
    "One pixel farm, run live by a small language model. It reads what the crops and animals need, picks the most urgent job, and walks there.",
};
export const viewport: Viewport = { themeColor: "#c7ecff" };

/**
 * Halaman Farm AI, sisi siang: siaran langsung satu kebun bersama dari backend (lib/farm/store.ts).
 * Layar lebar: peta besar di kanan dan tetap terlihat selama kartu di kiri digulir. HP: judul, status,
 * peta, baru kartunya.
 */
export default function FarmPage() {
  return (
    <PageWipe>
      <main id="main" tabIndex={-1} className="day bg-background outline-none [--band:2px] sm:[--band:3px] lg:[--band:4px]">
        <section id="farm" aria-labelledby="farm-title" className="relative isolate">
          <FarmSky />
          <FarmDriver />
          <div className="mx-auto grid w-full max-w-[112rem] gap-x-8 gap-y-5 px-4 pt-[calc(env(safe-area-inset-top)+5.25rem)] pb-16 sm:px-6 lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:px-8 lg:pb-24 xl:grid-cols-[24rem_minmax(0,1fr)] xl:gap-x-10 2xl:grid-cols-[28rem_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <ProjectTitle
                project="farm"
                id="farm-title"
                className="text-[3rem] [--drop:var(--color-straw)] max-[22.5rem]:text-[2rem] sm:text-[4rem] lg:text-[3rem] xl:text-[4rem]"
              />
              <p className="max-w-[46ch] text-base leading-relaxed text-pretty">
                A small language model runs this farm. It picks the most urgent job, walks there, and gets to work.
              </p>
              <FarmClock className="max-w-xl" />
              <FarmButtons className="hidden max-w-sm md:flex" />
            </div>
            <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <FarmWorld className="lg:sticky lg:top-[5.25rem] lg:mx-auto" />
            </div>
            <FarmCards className="max-lg:mt-5 max-lg:md:grid-cols-2" />
          </div>
        </section>
        <FarmStory />
      </main>
      <NextRobot after="farm" />
      <SiteFooter slim />
      <ThumbBar className="day border-t-3">
        <FarmButtons />
      </ThumbBar>
      <MotionDirector />
    </PageWipe>
  );
}
