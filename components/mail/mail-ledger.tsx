"use client";

import { toast } from "sonner";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { useMail } from "@/lib/hooks";
import { getMail, percent, place, senderOf, type Waiting } from "@/lib/mail/store";
import type { PostItem } from "@/lib/post/api";

/** Baris di buku catatan. Surat sendiri yang menunggu ikut memakai baris yang sama. */
const ROWS = 3;
const ROW = "grid h-7.5 grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-3 border-t border-crease text-sm";

export async function takeBack(id: string) {
  track("mail_cancel", {});
  const problem = await getMail().cancel(id);
  if (problem) toast(problem);
}

function Mark({ item }: { item: PostItem }) {
  if (!item.truth) return <i aria-hidden className="block size-4" />;
  const right = item.truth.label === item.result.verdict;
  const Icon = right ? CheckIcon : XIcon;
  return (
    <>
      <Icon aria-hidden weight="bold" className={cn("size-4 shrink-0", right ? "text-slot" : "text-seal")} />
      <span className="sr-only">{right ? "right" : "wrong"}</span>
    </>
  );
}

const CHIP = "grid h-6 w-12 shrink-0 place-items-center border-2 font-pixel text-xs";

export function WaitingRow({ letter, className }: { letter: Waiting; className?: string }) {
  return (
    <li className={cn(ROW, className)}>
      <span className={cn(CHIP, "border-inkpad bg-badge")}>you</span>
      <bdi className="min-w-0 truncate">{letter.text}</bdi>
      <span className="flex items-center gap-2 whitespace-nowrap tabular-nums">
        {letter.position > 0 ? place(letter.position) : "being read"}
        {letter.position > 0 && (
          <Button
            variant="ghost"
            onClick={() => takeBack(letter.id)}
            className="h-7 px-1.5 font-mono text-sm underline decoration-chrome underline-offset-4 hover:bg-crease/60 focus-visible:outline-2 focus-visible:outline-ring active:bg-crease pointer-coarse:h-11"
          >
            Take back
          </Button>
        )}
      </span>
    </li>
  );
}

/** Buku catatan di meja: surat sendiri yang menunggu, lalu yang terakhir disortir. */
export function MailLedger({ className }: { className?: string }) {
  const waiting = useMail((v) => v.waiting);
  const history = useMail((v) => v.history);
  const mine = useMail((v) => v.mine);
  const scored = useMail((v) => v.scored);
  const correct = useMail((v) => v.correct);
  const threshold = useMail((v) => v.threshold);
  const running = useMail((v) => v.ready && v.link !== "down");
  const mineNow = waiting.slice(0, ROWS);
  const done = history.slice(0, ROWS - mineNow.length);
  const blank = ROWS - mineNow.length - done.length;

  return (
    <section aria-labelledby="mail-ledger" className={cn("flex min-w-0 flex-col justify-between border-3 border-inkpad bg-letter px-3 pt-2 pb-0.5 shadow-px shadow-oak/45", className)}>
      <div className="flex items-baseline justify-between gap-3 pb-1">
        <h3 id="mail-ledger" className="font-pixel text-sm whitespace-nowrap">
          Just sorted
        </h3>
        <p className="truncate text-sm text-muted-foreground tabular-nums">
          {scored > 0 ? `right on ${correct} of ${scored} samples` : "samples have an answer key"}
        </p>
      </div>
      <ol>
        {mineNow.map((w) => (
          <WaitingRow key={w.id} letter={w} />
        ))}
        {done.map((item) => {
          const spam = item.result.verdict === "spam";
          return (
            <li key={item.seq} className={cn(ROW, "motion-safe:animate-log-in")}>
              <span className={cn(CHIP, spam ? "border-stamp text-seal" : "border-slot text-slot")}>{spam ? "spam" : "safe"}</span>
              <p className="min-w-0 truncate">
                {item.origin === "user" && (
                  <bdi className={mine.has(item.id) ? "text-cap" : "text-muted-foreground"}>{mine.has(item.id) ? "You" : senderOf(item)}: </bdi>
                )}
                <bdi>{item.text}</bdi>
              </p>
              <span className="flex items-center gap-2 tabular-nums">
                {percent(item.result.p_spam, item.result.source === "model" ? threshold : undefined)}
                <Mark item={item} />
              </span>
            </li>
          );
        })}
        {Array.from({ length: blank }, (_, i) => (
          <li key={`blank-${i}`} className={ROW}>
            <i aria-hidden className="h-6 w-12 border-2 border-crease" />
            {i === 0 && !done.length && !mineNow.length ? (
              <p className="truncate text-muted-foreground">{running ? "The first letter is still on the belt." : "Nothing sorted yet."}</p>
            ) : (
              <i aria-hidden className="h-2 w-2/3 bg-crease/70" />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
