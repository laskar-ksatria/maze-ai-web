import { ArrowUpRightIcon } from "@phosphor-icons/react/ssr";
import { cn } from "@/lib/utils";
import { FarmStrip } from "@/components/farm/farm-strip";
import { FarmHorizon, SkyPiece } from "@/components/farm/farm-sky";
import { PixelButton } from "@/components/ui/pixel-button";
import { ProjectTitle } from "@/components/site/project-title";

const SPECS = ["350M-parameter model", "24×15 map", "1 day = 4 minutes"];
const MODEL_URL = "https://huggingface.co/laskar-ks/farm-lfm2.5-350m";

// Bintang terakhir sebelum fajar: [left %, top % dari pita malam, berkedip?]
const STARS: [number, number, boolean][] = [
  [6, 12, false], [14, 34, true], [23, 8, false], [31, 26, false], [42, 16, true], [49, 38, false],
  [58, 10, false], [67, 30, true], [76, 18, false], [84, 36, false], [91, 9, true], [96, 28, false],
];

/**
 * Pembuka section Farm AI. Langitnya mulai dari warna malam di dasar hero, lalu lewat fajar ke
 * siang (pita dither dari dua palet kit). Matahari naik dan ladang tumbuh mengikuti gulir.
 */
export function FarmBanner() {
  return (
    <header className="relative isolate overflow-hidden bg-ice">
      <div aria-hidden className="sky-dawn absolute inset-x-0 top-0 -z-10">
        {STARS.map(([left, top, blink]) => (
          <i
            key={left}
            className={cn("absolute size-(--band) bg-sand/70", blink && "bg-butter motion-safe:animate-blink")}
            style={{ left: `${left}%`, top: `${top}%`, animationDelay: blink ? `${left * 37}ms` : undefined }}
          />
        ))}
      </div>
      {/* tiap benda: bungkus luar = tempat akhirnya, [data-drift] di dalam yang bergeser saat digulir */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute top-[calc(84*var(--band))] -right-16 sm:right-[6%] lg:right-auto lg:left-[44%]">
          <div data-drift="120">
            <SkyPiece kind="sun" size={61} className="size-[calc(61*var(--band))]" />
          </div>
        </div>
        <div className="absolute top-[calc(78*var(--band))] left-[4%]">
          <div data-drift="-160">
            <SkyPiece kind="cloud" seed={27} size={44} className="h-[calc(18*var(--band))] w-[calc(44*var(--band))]" />
          </div>
        </div>
        <div className="absolute top-[calc(88*var(--band))] right-[7%] hidden sm:block">
          <div data-drift="240">
            <SkyPiece kind="cloud" seed={12} size={58} className="h-[calc(24*var(--band))] w-[calc(58*var(--band))]" />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-site items-center gap-10 px-4 pt-[calc(96*var(--band)+1.25rem)] sm:px-6 sm:pt-[calc(96*var(--band)+2rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:gap-16 lg:px-8">
        <div className="flex min-w-0 flex-col gap-6">
          <ProjectTitle
            project="farm"
            id="farm-title"
            name="Farm AI"
            className="[--drop:var(--color-straw)]"
          />
          <ul aria-label="Farm facts" data-reveal className="flex flex-wrap gap-2">
            {SPECS.map((s) => (
              <li key={s} className="border-2 bg-card px-2.5 py-1 text-sm">
                {s}
              </li>
            ))}
          </ul>
          <p data-reveal className="text-lg leading-relaxed text-pretty sm:text-xl">
            A little farmer robot that runs a farm on its own. Crops and animals show what they need, the AI picks the
            most urgent job, walks there, and gets to work.
          </p>
          <p data-reveal className="text-base leading-relaxed text-pretty text-muted-foreground">
            Every choice comes from a small language model fine-tuned for this farm. It reads the robot&apos;s position and
            the five most urgent needs, then picks a job and plans the route. If it ever answers too late, a simple rule
            steps in. There is only one farm, and everyone here is watching the same one, live.
          </p>
          <div data-reveal>
            <PixelButton href={MODEL_URL} external tone="secondary" className="mr-1">
              Model on Hugging Face
              <ArrowUpRightIcon aria-hidden weight="bold" className="size-4" />
            </PixelButton>
          </div>
        </div>

        <figure data-reveal className="flex min-w-0 flex-col gap-3">
          <div className="border-3 bg-grass shadow-px-lg shadow-bark">
            <FarmStrip className="h-auto w-full" />
          </div>
          <figcaption className="text-sm text-muted-foreground">walk → water → walk → water</figcaption>
        </figure>
      </div>

      <FarmHorizon className="mt-10 h-[calc(58*var(--band))] border-b-3 lg:mt-2" />
    </header>
  );
}
