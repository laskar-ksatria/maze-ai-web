import { DemoControls } from "@/components/demo/demo-controls";
import { MazeView } from "@/components/demo/maze-view";
import { ProjectTitle } from "@/components/site/project-title";

/**
 * Section Maze AI, sisi malam. Judul, kontrol, dan kedua layar dirancang muat dalam satu layar
 * laptop, jadi klik robot di hero langsung mendarat di demo yang siap dipakai. Dibuka dengan pita
 * senja sebagai sambungan dari siang di section Farm; scroll-mt negatif melewati pita itu
 * dan sebagian jarak di atas judul.
 */
export function DemoSection() {
  return (
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="relative isolate scroll-mt-[calc(-96*var(--band)-var(--skip))] bg-night outline-none [--band:3px] [--skip:1.5rem] sm:[--skip:3rem] lg:[--band:4px] lg:[--skip:4.3125rem]"
    >
      <div aria-hidden className="sky-dusk" />
      {/* kertas blueprint samar, seperti labirin bawah tanah di hero */}
      <div
        aria-hidden
        className="bg-grid absolute inset-x-0 top-[calc(96*var(--band))] -z-10 h-[36rem] [mask-image:linear-gradient(to_bottom,transparent,black_25%,transparent)]"
      />
      <div className="mx-auto flex w-full max-w-site flex-col gap-6 px-4 pt-10 pb-16 sm:gap-7 sm:px-6 sm:pt-16 lg:px-8 lg:pt-18 lg:pb-24">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <ProjectTitle
            project="maze"
            id="demo-title"
            name="Maze AI"
            className="text-amber [--drop:var(--color-rust)]"
          />
          <p data-reveal className="max-w-[68ch] text-base leading-relaxed text-pretty lg:pb-1">
            A small AI model steers this robot through a maze it can&apos;t see.{" "}
            <span className="hidden sm:inline">
              It only knows the cells next to it, so it thinks out loud, maps every corridor it walks, and keeps going
              until it finds the exit.
            </span>
            <span className="sm:hidden">Every wall it finds goes on the map in its head.</span>
          </p>
        </div>
        <DemoControls />
        <MazeView />
      </div>
    </section>
  );
}
