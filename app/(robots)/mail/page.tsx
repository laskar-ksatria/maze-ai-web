import type { Metadata, Viewport } from "next";
import { MailLedger } from "@/components/mail/mail-ledger";
import { MailMonitor } from "@/components/mail/mail-monitor";
import { MailAiViewer, MailLogViewer } from "@/components/mail/mail-panels";
import { MailDriver, MailRoom } from "@/components/mail/mail-room";
import { MailStatus } from "@/components/mail/mail-status";
import { MailStory } from "@/components/mail/mail-story";
import { WriteCard, WriteDrawer } from "@/components/mail/mail-write";
import { MotionDirector } from "@/components/site/motion-director";
import { NextRobot } from "@/components/site/next-robot";
import { PageWipe } from "@/components/site/page-wipe";
import { ProjectTitle } from "@/components/site/project-title";
import { SiteFooter } from "@/components/site/site-footer";
import { ThumbBar } from "@/components/site/thumb-bar";

export const metadata: Metadata = {
  title: "Mail AI",
  description:
    "A robot at a sorting belt reads every letter and picks: inbox or shredder. Write one yourself and watch it get judged, live.",
};
export const viewport: Viewport = { themeColor: "#efe3c8" };

/**
 * Halaman Mail AI, sore hari di dalam kantor pos: siaran langsung satu ban bersama dari backend
 * (lib/mail/store.ts). Ruang sortirnya muat satu layar: judul dan tombol di dinding, mesin di
 * tengah (mengisi sisa tinggi), lalu meja berisi surat kosong dan buku catatan.
 */
export default function MailPage() {
  return (
    <PageWipe>
      <main id="main" tabIndex={-1} className="day mail bg-background outline-none">
        <section
          id="mail"
          aria-labelledby="mail-title"
          className="mail-scale bg-wallpaper relative flex min-h-[min(100svh,76rem)] flex-col pt-[calc(env(safe-area-inset-top)+4.25rem)] max-md:pb-[calc(4.4375rem+max(0.75rem,env(safe-area-inset-bottom)))]"
        >
          <MailDriver />
          <header className="mx-auto flex w-full max-w-site shrink-0 items-center justify-between gap-x-8 px-4 pt-2 pb-2 max-[22.5rem]:gap-x-2 max-[22.5rem]:px-3 sm:px-6 lg:px-8">
            <ProjectTitle
              project="mail"
              id="mail-title"
              className="shrink-0 text-[2rem] text-stamp [--drop:var(--color-inkpad)] sm:text-[3rem] lg:text-[3rem] xl:text-[3rem]"
            />
            <MailStatus className="flex-col items-end gap-y-0 md:hidden" />
            <div className="hidden shrink-0 gap-4 pr-1 md:flex">
              <MailAiViewer />
              <MailLogViewer />
            </div>
          </header>
          {/* pb = ruang minimum untuk mesinnya: 54 piksel pemindai + 27 lantai (lib/mail/room.ts) */}
          <MailRoom className="shrink-0 grow pb-[calc(81*var(--s))]">
            <MailMonitor className="mx-auto mt-[calc(5*var(--s))] w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] lg:w-[calc(100%-4rem)] xl:w-[min(58rem,calc(100%-172*var(--s)))]" />
          </MailRoom>
          <div className="bg-desk hidden shrink-0 border-y-(length:--s) border-inkpad md:block">
            <div className="mx-auto grid w-full max-w-site grid-cols-[minmax(0,14fr)_minmax(0,11fr)] gap-5 px-4 py-2 sm:px-6 max-lg:grid-cols-1 max-lg:gap-3 lg:px-8 short:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <WriteCard className="mr-1" />
              <MailLedger className="mr-1" />
            </div>
          </div>
        </section>
        <MailStory />
      </main>
      <NextRobot after="mail" />
      <SiteFooter slim />
      <ThumbBar className="day mail border-t-3">
        <div className="flex gap-3 max-[22.5rem]:gap-1.5">
          <WriteDrawer className="mr-1 flex-1" />
          <MailAiViewer compact className="mr-1" />
          <MailLogViewer compact className="mr-1" />
        </div>
      </ThumbBar>
      <MotionDirector />
    </PageWipe>
  );
}
