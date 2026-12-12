import { cn } from "@/lib/utils";
import { FarmStrip } from "@/components/farm/farm-strip";

const TITLE = "Farm AI";
const SPECS = ["16×16 tiles", "24×15 map", "number grid for the model"];

// Bintang pixel: [left %, top %, berkedip?]. Hanya di pita atas (semua layar) dan di sekitar
// strip kebun (desktop), supaya tidak pernah tampak seperti titik nyasar di tengah teks.
const STARS_TOP: [number, number, boolean][] = [
  [6, 3, false], [18, 5, true], [31, 2, false], [47, 4, false], [63, 2, true], [78, 5, false], [92, 3, false],
];
const STARS_SIDE: [number, number, boolean][] = [
  [60, 14, false], [68, 9, true], [77, 16, false], [86, 8, false], [95, 13, true], [62, 82, false],
  [74, 88, true], [84, 80, false], [97, 86, false], [58, 46, false], [99, 50, true],
];

/**
 * Pembuka section Farm AI: langit malam berbintang di atas strip rumput, judul pixel hijau,
 * dan potongan kebun yang hidup. Sengaja kontras dengan hero Maze AI (amber di atas grid).
 */
export function FarmBanner() {
  return (
    <header className="relative isolate overflow-hidden border-y border-panel bg-night">
      <div aria-hidden className="absolute inset-0 -z-10">
        {[...STARS_TOP.map((st) => [...st, false] as const), ...STARS_SIDE.map((st) => [...st, true] as const)].map(
          ([l, t, blink, side], i) => (
            <i
              key={i}
              className={cn(
                "absolute size-1 bg-sand/50",
                blink && "bg-butter/70 motion-safe:animate-blink",
                side && "hidden lg:block",
              )}
              style={{ left: `${l}%`, top: `${t}%`, animationDelay: blink ? `${i * 170}ms` : undefined }}
            />
          ),
        )}
        {/* tanah: rumput terang di atas, rumput gelap di bawah */}
        <div className="absolute inset-x-0 bottom-0 h-2 border-t-4 border-lime/70 bg-teal" />
      </div>

      <div className="mx-auto grid max-w-site items-center gap-10 px-4 pt-14 pb-16 sm:px-6 md:pt-20 md:pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)] lg:gap-16 lg:px-8 lg:pt-28 lg:pb-32">
        <div className="flex min-w-0 flex-col gap-6">
          <p data-scramble className="font-pixel text-sm text-mint">
            02 · next experiment
          </p>
          <h2
            id="farm-title"
            className="font-pixel text-[clamp(3rem,14vw,6.5rem)] leading-[0.9] tracking-wide text-lime [text-shadow:0.05em_0.05em_0_var(--color-teal)]"
          >
            <span className="sr-only">{TITLE}</span>
            <span aria-hidden data-jump>
              {[...TITLE].map((ch, i) => (
                <span key={i} className="inline-block">
                  {ch === " " ? "\u00a0" : ch}
                </span>
              ))}
            </span>
          </h2>
          <ul aria-label="Kit specs" className="flex flex-wrap gap-2">
            {SPECS.map((s) => (
              <li key={s} className="border-2 border-wall bg-panel px-2.5 py-1 text-sm text-sand">
                {s}
              </li>
            ))}
          </ul>
          <p className="text-lg leading-relaxed text-pretty text-sand sm:text-xl">
            A little farmer robot that runs a farm on its own. Crops and animals show what they need, the AI picks the
            most urgent job, walks there, and gets to work.
          </p>
          <p className="hidden text-base leading-relaxed text-pretty text-muted-foreground md:block">
            Watering, sowing, and harvesting corn and wheat. Feeding the chickens, cows, and fish. Refilling water at the
            well and dropping the harvest at the barn. When night falls, it heads home to sleep.
          </p>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            <span className="text-amber">›</span> For now a simple priority rule plays the farmer. The whole farm is
            also a grid of numbers, ready for a model to read.
          </p>
        </div>

        <figure className="flex min-w-0 flex-col gap-3">
          <div className="border-2 border-ink bg-teal shadow-px-lg shadow-teal/60">
            <FarmStrip className="h-auto w-full" />
          </div>
          <figcaption className="text-sm text-muted-foreground">walk → water → walk → water</figcaption>
        </figure>
      </div>
    </header>
  );
}
