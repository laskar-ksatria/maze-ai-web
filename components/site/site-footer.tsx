import { BackToTop } from "@/components/site/back-to-top";
import { NightScene } from "@/components/site/night-scene";
import { SceneBot } from "@/components/site/scene-bot";

const CREDIT = ["created", "by", "Laskar", "Ksatria", "Satika"];
/** dua kata pertama kecil, nama besar */
const LEAD = 2;

function Word({ word }: { word: string }) {
  return (
    <span className="inline-block">
      {[...word].map((ch, i) => (
        <span key={i} data-char>
          {ch}
        </span>
      ))}
    </span>
  );
}

/**
 * Penutup: langit kebun jadi senja lalu malam lagi, dan halaman kembali ke dunia di hero.
 * Petani sudah tidur, robot labirin masih bekerja.
 */
export function SiteFooter() {
  return (
    <footer id="credit" className="bg-night [--band:2px] sm:[--band:3px]">
      <div aria-hidden className="sky-dusk" />
      <div className="scene-scale relative isolate overflow-hidden [--ground:calc(var(--s)*44)]">
        <div aria-hidden data-ground className="absolute inset-x-0 bottom-0 -z-20 h-(--ground) border-t-4 border-wall bg-panel" />
        <NightScene />
        <div data-copy className="mx-auto flex max-w-site flex-col items-center gap-3 px-4 pt-6 text-center sm:px-6 lg:px-8">
          <p data-type className="font-pixel">
            <span className="sr-only">{CREDIT.join(" ")}</span>
            <span aria-hidden className="block text-base text-dusk sm:text-lg">
              {CREDIT.slice(0, LEAD).map((w, i) => (
                <span key={w}>
                  {i > 0 && " "}
                  <Word word={w} />
                </span>
              ))}
            </span>
            <span
              aria-hidden
              className="mt-2 block text-[clamp(1.875rem,5.4vw,4rem)] leading-[1.05] text-amber [text-shadow:0.0625em_0.0625em_0_var(--color-rust)]"
            >
              {CREDIT.slice(LEAD).map((w, i) => (
                <span key={w}>
                  {i > 0 && " "}
                  <Word word={w} />
                </span>
              ))}
            </span>
          </p>
          <BackToTop className="flex min-h-11 items-center px-3 font-pixel text-sm text-sand transition-colors hover:text-amber focus-visible:outline-2 focus-visible:outline-amber active:text-butter">
            Back to top&nbsp;<span aria-hidden className="font-mono text-base">↑</span>
          </BackToTop>
        </div>
        {/* tempat bulan dan kedua robot */}
        <div aria-hidden className="h-[calc(var(--ground)+30*var(--u))]" />
        <SceneBot name="maze" light="night" drop={false} />
        <SceneBot name="farm" light="night" drop={false} />
      </div>
    </footer>
  );
}
