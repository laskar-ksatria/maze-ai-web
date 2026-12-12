import { HeroMap } from "@/components/site/hero-map";
import { PixelButton } from "@/components/ui/pixel-button";

const TITLE = "Maze AI";

export function Hero() {
  return (
    <header id="top" className="relative isolate overflow-hidden border-b border-panel bg-grid">
      <HeroMap />
      <div className="mx-auto grid max-w-site gap-8 px-4 pt-10 pb-10 sm:px-6 md:pt-20 md:pb-32 lg:px-8">
        <div className="flex max-w-2xl min-w-0 flex-col gap-7">
          <h1 className="font-pixel text-[clamp(3.5rem,17vw,8.5rem)] leading-[0.9] tracking-wide text-amber [text-shadow:0.05em_0.05em_0_var(--color-rust)]">
            <span className="sr-only">{TITLE}</span>
            <span aria-hidden>
              {[...TITLE].map((ch, i) => (
                <span
                  key={i}
                  className="inline-block motion-safe:animate-drop"
                  style={{ animationDelay: `${120 + i * 70}ms` }}
                >
                  {ch === " " ? " " : ch}
                </span>
              ))}
            </span>
          </h1>

          <p className="text-lg leading-relaxed text-pretty text-sand motion-safe:animate-rise motion-safe:[animation-delay:350ms] sm:text-xl">
            <span className="md:hidden">A little robot, steered by a small AI model, finds its way out of a maze it can&apos;t see.</span>
            <span className="hidden md:inline">
              A little robot, steered by a small AI model, finds its way out of a maze it can&apos;t see. It only knows
              the cells next to it, so it thinks out loud, maps every corridor it walks, and keeps going until it
              reaches the exit.
            </span>
          </p>
          <p className="hidden text-base leading-relaxed text-pretty text-muted-foreground motion-safe:animate-rise motion-safe:[animation-delay:450ms] md:block">
            Generate a maze of your own, press play, and watch it work: the real maze on one side, the map in its
            head on the other, and every thought and step in a live terminal.
          </p>

          <div className="flex flex-col gap-4 pt-1 motion-safe:animate-rise motion-safe:[animation-delay:550ms] sm:flex-row">
            <PixelButton href="#demo" size="lg" className="mr-1">
              Watch the demo
            </PixelButton>
            <PixelButton href="#farm" tone="dark" size="lg" className="mr-1">
              Meet Farm AI
            </PixelButton>
          </div>
          <p className="hidden text-sm text-muted-foreground md:pointer-fine:block">
            <span className="text-amber">›</span> Move your cursor here and the robot maps the background.
          </p>
        </div>

      </div>
    </header>
  );
}
