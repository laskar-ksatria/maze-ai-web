import type { ReactNode } from "react";
import { MailStoryStage, Threshold } from "@/components/mail/mail-story-stage";
import { Words } from "@/components/site/words";

const CAPTIONS: { title: string; body: ReactNode }[] = [
  {
    title: "It waits in line",
    body: "Sample letters and the ones visitors write share one line. Everyone here watches the same belt.",
  },
  {
    title: "It gets read",
    body: "The reader is a small Gemma model, fine-tuned in English and Indonesian.",
  },
  {
    title: "It gets weighed",
    body: (
      <>
        The needle shows how much it looks like spam. <Threshold /> or more is spam, anything below is safe.
      </>
    ),
  },
  {
    title: "Inbox or shredder",
    body: "Safe letters go up the tube, spam gets shredded. Samples have an answer key, so mistakes show.",
  },
];

/** Penjelasan di bawah ruang sortir: satu surat contoh menempuh ban yang sama, digerakkan gulir. */
export function MailStory() {
  return (
    <section aria-labelledby="mail-how" className="mail-scale bg-wallpaper relative border-b-3 border-inkpad">
      <MailStoryStage
        captions={CAPTIONS}
        intro={<Words id="mail-how" text="How a letter gets judged" className="text-base leading-tight text-stamp min-[22.5rem]:text-xl sm:text-[2rem] sm:leading-[1.1]" />}
      />
    </section>
  );
}
