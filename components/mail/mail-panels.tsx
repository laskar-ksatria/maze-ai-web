"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowUpRightIcon, BrainIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/kit/panel";
import { PixelButton } from "@/components/ui/pixel-button";
import { useMail } from "@/lib/hooks";
import { kindOf, percent, senderOf, sourceText } from "@/lib/mail/store";
import type { PostItem } from "@/lib/post/api";

const MODEL_URL = "https://huggingface.co/laskar-ks/spam-gemma3-270m";

type ViewerProps = {
  className?: string;
  /** bar bawah HP: cukup ikonnya */
  compact?: boolean;
};

/* ── AI view ───────────────────────────────────────────────────────────── */

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2.5">
      <h3 className="font-pixel text-sm">{title}</h3>
      {children}
    </section>
  );
}

/** Dua kemungkinan kata pertama jawaban model, dengan garis ambang. */
function FirstWord({ item, threshold }: { item: PostItem | null; threshold: number }) {
  const p = item?.result.p_spam ?? null;
  const byModel = item?.result.source === "model";
  const rows = [
    { word: "spam", hint: "", v: p ?? 0, fill: "bg-stamp" },
    { word: "ham", hint: "(not spam)", v: p === null ? 0 : 1 - p, fill: "bg-slot" },
  ];
  return (
    <div className="flex flex-col gap-3 border-3 border-inkpad bg-letter p-3 sm:p-4">
      {rows.map(({ word, hint, v, fill }) => (
        <div key={word} className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1">
          <p className="col-span-2 text-sm">
            <span className="font-pixel">{word}</span> <span className="text-muted-foreground">{hint}</span>
          </p>
          <div className="relative h-5 bg-crease">
            <span className={cn("absolute inset-0 origin-left transition-transform duration-500 ease-out-expo motion-reduce:transition-none", fill)} style={{ transform: `scaleX(${v})` }} />
            {word === "spam" && byModel && (
              <span aria-hidden className="absolute -inset-y-1 w-0.5 bg-inkpad outline-2 outline-letter" style={{ left: `${threshold * 100}%` }} />
            )}
          </div>
          <p className="text-right text-sm tabular-nums">{p === null ? "?" : percent(v, word === "spam" && byModel ? threshold : undefined)}</p>
        </div>
      ))}
    </div>
  );
}

/** Surat-surat terakhir di garis 0–100%. Yang berdekatan ditumpuk ke atas supaya semuanya terhitung. */
function Spread({ items, threshold }: { items: readonly PostItem[]; threshold: number }) {
  const dots = items.slice(0, 24).filter((i) => i.result.p_spam !== null);
  const levels: number[] = [];
  dots.forEach((item, i) => {
    const near = dots.slice(0, i).filter((o) => Math.abs((o.result.p_spam ?? 0) - (item.result.p_spam ?? 0)) < 0.025).length;
    levels.push(near);
  });
  return (
    <div className="flex flex-col gap-2 border-3 border-inkpad bg-letter p-3 sm:p-4">
      <div aria-hidden className="relative h-20 border-b-2 border-inkpad">
        <span className="absolute inset-y-0 right-0 border-l-2 border-inkpad bg-stamp/10" style={{ left: `${threshold * 100}%` }} />
        {dots.map((item, i) => (
          <i
            key={item.seq}
            className={cn("absolute size-2.5 -translate-x-1/2 border-2 border-inkpad", item.result.verdict === "spam" ? "bg-stamp" : "bg-slot")}
            style={{ left: `calc(${2 + (item.result.p_spam ?? 0) * 96}% + ${Math.floor(levels[i] / 6) * 11}px)`, bottom: `${(levels[i] % 6) * 12}px` }}
          />
        ))}
      </div>
      <div aria-hidden className="relative h-5 text-xs text-muted-foreground tabular-nums">
        <span className="absolute left-0">0%</span>
        <span className="absolute -translate-x-1/2 text-foreground" style={{ left: `${threshold * 100}%` }}>
          {percent(threshold)}
        </span>
        <span className="absolute right-0">100%</span>
      </div>
      <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
        {dots.length ? "Each square is one letter. The further from the line, the surer the model was." : "Fills up as letters get sorted."}
      </p>
    </div>
  );
}

function AiView() {
  const item = useMail((v) => v.item);
  const history = useMail((v) => v.history);
  const threshold = useMail((v) => v.threshold);
  const done = useMail((v) => v.phase === "verdict" || v.phase === "leave");
  const shown = (done ? item : null) ?? history[0] ?? null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain pb-2">
      <div className="grid shrink-0 gap-6 lg:grid-cols-2">
        <Step title="What the model reads">
          <pre className="min-h-32 flex-1 border-3 border-inkpad bg-inkpad p-3 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap text-letter sm:p-4">
            <span className="text-chrome">Message:</span>
            {"\n"}
            <bdi>{shown?.text ?? "Nothing sorted yet."}</bdi>
          </pre>
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            Only the text. It never sees who sent it, and it never opens a link.
          </p>
        </Step>
        <Step title="Its first word">
          <FirstWord item={shown} threshold={threshold} />
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
            {shown && shown.result.source !== "model"
              ? `This one was decided by the ${sourceText(shown.result)}.`
              : `The model answers in a word or two. We look at how likely that first word is to be “spam”. From ${percent(threshold)} up, the letter goes to the shredder.`}
          </p>
        </Step>
      </div>
      <Step title="How sure it has been">
        <Spread items={history} threshold={threshold} />
      </Step>
      <PixelButton href={MODEL_URL} external tone="secondary" className="mr-1 mb-1 self-start">
        Model on Hugging Face
        <ArrowUpRightIcon aria-hidden weight="bold" className="size-4" />
      </PixelButton>
    </div>
  );
}

export function MailAiViewer({ className, compact = false }: ViewerProps) {
  return (
    <Panel
      theme="mail"
      panel="mail_ai_view"
      title="Inside the mail AI"
      description="The last letter it judged, and how it made the call."
      className={className}
      button={
        <>
          <BrainIcon aria-hidden className="size-5" />
          <span className={cn(compact && "sr-only")}>AI view</span>
        </>
      }
    >
      <AiView />
    </Panel>
  );
}

/* ── logs ──────────────────────────────────────────────────────────────── */

function Entry({ item, mine, threshold }: { item: PostItem; mine: boolean; threshold: number }) {
  const { verdict, p_spam, source } = item.result;
  const spam = verdict === "spam";
  const wrong = item.truth && item.truth.label !== verdict;
  return (
    <li className="grid gap-x-4 gap-y-0.5 motion-safe:animate-log-in sm:grid-cols-[6ch_minmax(0,1fr)]">
      <span className="text-chrome tabular-nums">#{item.seq}</span>
      <div className="min-w-0">
        <p className="text-pretty break-words whitespace-pre-wrap text-letter">
          {item.origin === "user" && <bdi className="text-chrome">{mine ? "You" : senderOf(item)}: </bdi>}
          <bdi>{item.text}</bdi>
        </p>
        <p className={spam ? "text-coral" : "text-mint"}>
          {spam ? `spam, ${kindOf(item)}` : "safe"}
          <span className="text-chrome tabular-nums"> at {percent(p_spam, source === "model" ? threshold : undefined)}</span>
        </p>
        <p className={cn("text-xs", wrong || source !== "model" ? "text-badge" : "text-chrome")}>
          {sourceText(item.result)}
          {wrong && `. Wrong, it was ${item.truth?.label === "spam" ? "spam" : "safe"}`}
        </p>
      </div>
    </li>
  );
}

function MailLog() {
  const history = useMail((v) => v.history);
  const mine = useMail((v) => v.mine);
  const threshold = useMail((v) => v.threshold);
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  // ikuti baris terbaru, kecuali pengunjung sedang membaca yang lama
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [history]);
  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
      }}
      role="log"
      aria-live="off"
      aria-label="Sorted letters"
      tabIndex={0}
      data-vaul-no-drag
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-3 border-inkpad bg-inkpad p-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:outline-ring sm:p-4 md:h-[28rem] md:flex-none"
    >
      {history.length ? (
        <ol className="flex flex-col gap-3">
          {history.toReversed().map((item) => (
            <Entry key={item.seq} item={item} mine={mine.has(item.id)} threshold={threshold} />
          ))}
        </ol>
      ) : (
        <p className="py-8 text-center text-chrome">Nothing sorted yet. A letter takes about eight seconds.</p>
      )}
    </div>
  );
}

export function MailLogViewer({ className, compact = false }: ViewerProps) {
  return (
    <Panel
      theme="mail"
      panel="mail_logs"
      title="Mail log"
      description="The latest letters: the call, the odds, and who made it."
      className={className}
      button={
        <>
          <TerminalWindowIcon aria-hidden className="size-5" />
          <span className={cn(compact && "sr-only")}>Logs</span>
        </>
      }
    >
      <MailLog />
    </Panel>
  );
}
