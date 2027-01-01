import { BackToTop } from "@/components/site/back-to-top";
import { NightScene } from "@/components/site/night-scene";
import { SceneBot } from "@/components/site/scene-bot";
import { SocialLinks } from "@/components/site/social-links";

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
 * Penutup. Di landing: dunia yang sama, sekarang malam untuk semuanya; petani sudah tidur, Alcyone
 * membaca, robot labirin dan robot pos masih bekerja. `slim` = satu baris, di halaman robot (sesudah ajakan berikutnya).
 */
export function SiteFooter({ slim = false }: { slim?: boolean }) {
  if (slim) {
    return (
      <footer className="border-t-2 border-wall bg-night">
        <div className="mx-auto flex max-w-site flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
          <p className="font-pixel text-sm text-dusk">
            {CREDIT.slice(0, LEAD).join(" ")} <span className="text-amber">{CREDIT.slice(LEAD).join(" ")}</span>
          </p>
          <SocialLinks />
        </div>
      </footer>
    );
  }
  return (
    <footer className="bg-night">
      <div className="scene-scale relative isolate overflow-hidden [--gap:calc(var(--s)*38)] [--ground:calc(var(--s)*44)] max-md:[--u:calc(var(--s)*2)] md:[--gap:calc(var(--s)*60)]">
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
          <SocialLinks className="mt-2" />
          <BackToTop className="flex min-h-11 items-center px-3 font-pixel text-sm text-sand transition-colors hover:text-amber focus-visible:outline-2 focus-visible:outline-amber active:text-butter">
            Back to top&nbsp;<span aria-hidden className="font-mono text-base">↑</span>
          </BackToTop>
        </div>
        {/* tempat bulan dan keempat robot */}
        <div aria-hidden className="h-[calc(var(--ground)+30*var(--u))]" />
        <SceneBot name="maze" />
        <SceneBot name="alcyone" />
        <SceneBot name="mail" />
        <SceneBot name="farm" asleep />
      </div>
    </footer>
  );
}
