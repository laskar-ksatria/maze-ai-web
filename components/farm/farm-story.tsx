import type { ReactNode } from "react";
import { ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import { cn } from "@/lib/utils";
import { FarmDay } from "@/components/farm/farm-day";
import { Words } from "@/components/site/words";
import { PixelButton } from "@/components/ui/pixel-button";

const MODEL_URL = "https://huggingface.co/laskar-ks/farm-lfm2.5-350m";

const PHASES: { phase: string; span: string; dot: string; title: string; body: ReactNode }[] = [
  {
    phase: "Morning",
    span: "45 s",
    dot: "bg-straw",
    title: "The farm shows what it needs",
    body: "Dry soil, empty feeders, ripe rows. Every need goes into one queue, and its score climbs the longer it waits.",
  },
  {
    phase: "Day",
    span: "1 min 45 s",
    dot: "bg-azure",
    title: "The model picks one job",
    body: "It reads the robot's position and the five most urgent needs, then picks a job and plans the route there. It learned the 24×15 map in training, so a few lines of text are enough.",
  },
  {
    phase: "Afternoon",
    span: "1 min",
    dot: "bg-ember",
    title: "Too slow? A rule steps in",
    body: "If the answer comes too late, a simple backup rule chooses instead and the robot keeps moving. The log says who made every decision.",
  },
  {
    phase: "Night",
    span: "30 s",
    dot: "bg-wall",
    title: "Then it goes home to sleep",
    body: "There is only one farm, so everyone here watches the same robot go to bed. All of this runs on a 350M-parameter language model, fine-tuned for this farm.",
  },
];

/**
 * Cerita halaman Farm: satu hari, diputar oleh gulir. Panggungnya menempel di layar dan kartunya bergulir
 * biasa di atasnya, jadi teksnya selalu terbaca apa pun warna langitnya. Reduced motion: panggungnya
 * gambar siang yang diam dan semua kartunya berjejer di bawahnya.
 */
export function FarmStory() {
  return (
    <section data-day aria-labelledby="farm-day" className="relative border-t-3 bg-background">
      <div className="h-[46svh] motion-safe:sticky motion-safe:top-0 motion-safe:h-svh">
        <FarmDay />
      </div>
      <div className="relative mx-auto w-full max-w-site px-4 sm:px-6 lg:px-8 motion-safe:-mt-[100svh]">
        <Words
          id="farm-day"
          text="One day on the farm takes 4 minutes"
          className="max-w-[17ch] text-[2rem] leading-[1.1] max-[22.5rem]:text-[1.6rem] motion-safe:absolute motion-safe:top-[calc(env(safe-area-inset-top)+5.5rem)] motion-reduce:pt-10 sm:text-[3rem] lg:text-[4rem]"
        />
        <ol className="grid grid-cols-1 gap-6 motion-reduce:py-10 motion-reduce:md:grid-cols-2">
          {PHASES.map(({ phase, span, dot, title, body }, i) => (
            <li
              key={phase}
              className={cn(
                "flex motion-safe:min-h-svh motion-safe:items-center",
                // kartu selalu di seberang matahari: terbit di kiri, lalu siang sampai bulan naik di kanan.
                // yang pertama juga turun sedikit, memberi tempat untuk judul
                i === 0 && "motion-safe:items-end motion-safe:pb-[calc(50svh-11rem)] motion-safe:md:justify-end",
              )}
            >
              <article className="flex w-full max-w-lg flex-col gap-3 border-3 bg-card p-5 shadow-px-lg shadow-bark/80 max-sm:shadow-px sm:p-6">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <i aria-hidden className={cn("size-3 border-2", dot)} />
                  {phase}, {span}
                </p>
                <h3 className="font-pixel text-xl leading-tight text-balance sm:text-2xl">{title}</h3>
                <p className="text-base leading-relaxed text-pretty">{body}</p>
                {phase === "Night" && (
                  <PixelButton href={MODEL_URL} external tone="secondary" className="mt-1 mr-1 self-start">
                    <span>
                      <span className="max-[24rem]:sr-only">Model on </span>Hugging Face
                    </span>
                    <ArrowUpRightIcon aria-hidden weight="bold" className="size-4" />
                  </PixelButton>
                )}
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
