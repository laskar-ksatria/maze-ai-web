import type { Metadata, Viewport } from "next";
import { ChatSky } from "@/components/alcyone/chat-sky";
import { ChatWindow } from "@/components/alcyone/chat-window";
import { MotionDirector } from "@/components/site/motion-director";
import { NextRobot } from "@/components/site/next-robot";
import { PageWipe } from "@/components/site/page-wipe";
import { SiteFooter } from "@/components/site/site-footer";

export const metadata: Metadata = {
  title: "Alcyone 2.0",
  description:
    "A baby language model, trained from zero on ~600 million tokens from Wikipedia, in English and Indonesian. Ask it something.",
};
export const viewport: Viewport = { themeColor: "#0d0f14" };

/** Halaman Alcyone: satu layar berisi jendela chat di bawah gugus Pleiades. Jawabannya masih contoh (lib/alcyone/model.ts). */
export default function AlcyonePage() {
  return (
    <PageWipe>
      <main id="main" tabIndex={-1} className="bedtime bg-background outline-none">
        <section
          aria-labelledby="alcyone-title"
          className="chat-scale relative isolate overflow-clip px-[clamp(0.875rem,4vw,3rem)] pt-[calc(env(safe-area-inset-top)+4.25rem)] pb-16 md:pb-20"
        >
          <ChatSky />
          <div className="relative mx-auto max-w-[72.5rem]">
            <header className="flex flex-col-reverse items-start gap-4 pt-2 md:flex-row md:[@media(max-height:56rem)]:pt-0 md:items-center md:justify-between md:gap-8 md:pr-44">
              <div className="max-w-2xl min-w-0">
                <h1 id="alcyone-title" className="font-pixel text-[clamp(2.25rem,5.2vw,3.75rem)] leading-[1.05] tracking-tight">
                  Alcyone 2.0
                </h1>
                <p className="mt-3 text-pretty text-moonlit md:mt-4 md:text-[1.0625rem] md:leading-relaxed">
                  A baby language model, trained from zero on ~600 million tokens from Wikipedia, in English and Indonesian.
                </p>
                {/* HP: robotnya berdiri di sebelah kanan kalimat ini */}
                <p className="mt-2.5 text-pretty text-moonlit max-md:min-h-20 max-md:max-w-[calc(100%-8rem)] md:text-[1.0625rem] md:leading-relaxed">
                  Ask it something. It&apos;s still small, so it will get things wrong.
                </p>
              </div>
              <div
                data-cluster
                role="img"
                aria-label="Pixel drawing of the Pleiades star cluster. Its brightest star is Alcyone."
                className="relative h-36 w-68 shrink-0 self-end md:h-42 md:w-50 md:self-auto lg:w-70"
              >
                <span aria-hidden data-tag className="absolute top-0 left-0 text-sm text-moonlit opacity-0">
                  Alcyone
                </span>
              </div>
            </header>
            <ChatWindow />
          </div>
        </section>
      </main>
      <NextRobot after="alcyone" />
      <SiteFooter slim />
      <MotionDirector />
    </PageWipe>
  );
}
