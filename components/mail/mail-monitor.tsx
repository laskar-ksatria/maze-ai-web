"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { onTick } from "@/lib/kit/ticker";
import { useMail, useReducedMotion } from "@/lib/hooks";
import { Bot } from "@/components/kit/bot";
import { PixelButton } from "@/components/ui/pixel-button";
import { DIAL_H, DIAL_W, drawDial } from "@/lib/mail/dial";
import { getMail, kindOf, percent, senderOf, type Phase } from "@/lib/mail/store";
import type { PostItem } from "@/lib/post/api";
import { MailStatus } from "@/components/mail/mail-status";

const stamped = (phase: Phase) => phase === "verdict" || phase === "leave";

/* ── bingkai atas ──────────────────────────────────────────────────────── */

function Caption() {
  const item = useMail((v) => v.item);
  const mine = useMail((v) => v.isMine);
  const phase = useMail((v) => v.phase);
  const read = useMail((v) => v.read);
  const ready = useMail((v) => v.ready);
  const down = useMail((v) => v.link === "down");
  const done = !!item && stamped(phase);
  const spam = item?.result.verdict === "spam";

  let text = "Waiting for the next letter";
  if (down) text = "The belt has stopped";
  else if (!ready) text = "Switching on the belt";
  else if (done) text = spam ? "Spam. Into the shredder." : "Safe. Up to the inbox.";
  else if (item && phase === "read") text = `Reading word ${read} of ${item.words}`;
  else if (item && phase === "arrive") text = mine ? "Here comes your letter" : item.origin === "user" ? "A letter from a visitor" : "Next letter";

  return (
    <div className="flex min-h-7 items-center gap-2.5 px-1 pb-[calc(2*var(--s))] text-letter md:min-h-8 short:min-h-7">
      <i
        aria-hidden
        className={cn(
          "size-3 shrink-0 border-2 border-inkpad",
          down ? "bg-inkpad" : done ? (spam ? "bg-coral" : "bg-mint") : phase === "read" ? "bg-badge motion-safe:animate-pulse-px" : "bg-chrome",
        )}
      />
      <p className="min-w-0 flex-1 truncate text-sm tabular-nums md:text-base">{text}</p>
      <MailStatus className="hidden text-letter/90 md:flex" />
      {/* hanya putusan surat sendiri yang dibacakan; surat lain lewat tanpa suara */}
      <p aria-live="polite" className="sr-only">
        {done && mine ? `Your letter was stamped ${spam ? "spam" : "safe"}, ${percent(item.result.p_spam)} spam chance.` : ""}
      </p>
    </div>
  );
}

/* ── surat ─────────────────────────────────────────────────────────────── */

// surat pendek ditulis besar, yang panjang lebih kecil dan ikut bergeser saat dibaca. cqw = lebar kertas
const SIZE = {
  short: "text-[clamp(1.125rem,4cqw,1.5rem)]",
  medium: "text-[clamp(1rem,3.4cqw,1.25rem)] max-md:[@media(min-height:47rem)]:text-lg",
  long: "text-[clamp(1rem,3cqw,1.0625rem)]",
};

function Letter({ item }: { item: PostItem }) {
  const phase = useMail((v) => v.phase);
  const read = useMail((v) => v.read);
  const mine = useMail((v) => v.isMine);
  const words = useMemo(() => item.text.split(/\s+/).filter(Boolean), [item.text]);
  const done = stamped(phase);
  const spam = item.result.verdict === "spam";
  const reduce = useReducedMotion();
  const size = SIZE[item.text.length <= 55 ? "short" : item.text.length <= 130 ? "medium" : "long"];

  // surat panjang: kertasnya naik per baris utuh mengikuti kata yang sedang dibaca
  const view = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const box = view.current;
    const p = text.current;
    const word = p?.children[Math.max(0, read - 1)] as HTMLElement | undefined;
    if (!box || !p || !word) return;
    const line = parseFloat(getComputedStyle(p).lineHeight) || 32;
    const rows = Math.max(1, Math.floor((box.clientHeight + 4) / line));
    // baris yang hanya kelihatan sepotong di bawah disembunyikan
    box.style.clipPath = `inset(-4px -4px ${Math.max(0, box.clientHeight - 4 - rows * line)}px -4px)`;
    const first = Math.floor(word.offsetTop / line);
    const last = Math.ceil((word.offsetTop + word.offsetHeight - 6) / line);
    const shift = Math.max(0, Math.min(first, last - rows));
    p.style.transform = shift ? `translateY(${-shift * line}px)` : "";
  }, [read]);

  return (
    <article
      className={cn(
        "@container absolute inset-[calc(2*var(--s))] flex flex-col border-(length:--s) border-inkpad bg-letter md:inset-[calc(3*var(--s))]",
        phase === "arrive" && "motion-safe:animate-paper-in",
        phase === "leave" && "motion-safe:animate-paper-out",
        phase === "wait" && "invisible",
      )}
    >
      <div aria-hidden className="airmail-band shrink-0 [--s:1px]" />
      <div className={cn("flex min-h-0 flex-1 flex-col gap-1.5 px-3 pt-2 pb-2 md:gap-2 md:px-5 md:pt-3", phase === "verdict" && "motion-safe:animate-thud")}>
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-baseline gap-2">
            <span className="text-sm text-muted-foreground">From</span>
            <span className={cn("truncate font-pixel text-sm md:text-base", mine && "text-cap")}>
              <bdi>{senderOf(item)}</bdi>
              {mine && " (you)"}
            </span>
          </p>
          {/* prangko bergambar robot; warnanya mengikuti putusan */}
          <span aria-hidden className="block shrink-0 rotate-3 bg-letter p-[3px] outline-2 outline-crease outline-dashed">
            <span className={cn("block p-0.5 transition-colors duration-200", !done ? "bg-cap" : spam ? "bg-stamp" : "bg-slot")}>
              <Bot name="mail" className="[--u:1.5px] md:[--u:2px]" />
            </span>
          </span>
        </div>
        <div ref={view} className={cn("min-h-0 flex-1 pt-1", reduce ? "overflow-y-auto" : "overflow-hidden")}>
          <p
            ref={text}
            dir="auto"
            className={cn("relative leading-[1.75] transition-transform duration-300 ease-out-expo [overflow-wrap:anywhere]", size)}
          >
            {/* selalu teks biasa: ditulis pengunjung lain, jadi tautannya pun tidak bisa diklik */}
            {words.map((w, i) => (
              <Fragment key={i}>
                <span
                  className={cn(
                    "box-decoration-clone border-b-3 px-0.5 transition-colors duration-200",
                    i >= read ? "border-transparent text-inkpad/55"
                    : done ? (spam ? "border-stamp bg-blush" : "border-slot bg-sage")
                    : i === read - 1 ? "border-badge bg-badge"
                    : "border-crease",
                  )}
                >
                  {w}
                </span>{" "}
              </Fragment>
            ))}
          </p>
        </div>
      </div>
      {done && (
        <div
          className={cn(
            "pointer-events-none absolute right-3 bottom-2.5 -rotate-8 border-4 px-3 pt-0.5 pb-1.5 text-center font-pixel mix-blend-multiply outline-2 outline-offset-3 mask-ink motion-safe:animate-stamp md:right-6 md:bottom-4 md:border-5",
            spam ? "border-stamp text-stamp outline-stamp" : "border-slot text-slot outline-slot",
          )}
        >
          <span className="block text-[1.625rem] leading-none md:text-[2rem] md:tall:text-[2.5rem]">{spam ? "Spam" : "Safe"}</span>
          {spam && <span className="block text-xs md:text-sm">{kindOf(item)}</span>}
        </div>
      )}
    </article>
  );
}

/* ── meteran ───────────────────────────────────────────────────────────── */

/**
 * Jarum pada pegas: ragu di tengah selama surat dibaca, lalu mengayun ke peluang spam dari model
 * tepat sebelum cap jatuh. Garis ambangnya hanya ada bila modelnya sendiri yang memutuskan.
 */
function Dial() {
  const ref = useRef<HTMLCanvasElement>(null);
  // di luar efek: posisi jarum bertahan saat pita ambangnya berganti
  const needle = useRef({ at: 0, vel: 0 });
  const reduce = useReducedMotion();
  const still = useMail((v) => (reduce ? (v.item?.result.p_spam ?? 0) : null));
  const threshold = useMail((v) => (v.item && v.item.result.source !== "model" && stamped(v.phase) ? null : v.threshold));

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    if (still !== null) {
      drawDial(ctx, still, threshold);
      return;
    }
    return onTick((dt, clock) => {
      const { item, phase } = getMail().getSnapshot();
      const goal =
        phase === "read" ? 0.45 + Math.sin(clock / 210) * 0.08 + Math.sin(clock / 83) * 0.03
        : item && stamped(phase) ? (item.result.p_spam ?? 0.5)
        : 0;
      const n = needle.current;
      const t = Math.min(dt, 34) / 1000;
      const k = phase === "verdict" ? 210 : 70;
      n.vel += ((goal - n.at) * k - n.vel * 2 * Math.sqrt(k) * 0.6) * t;
      n.at += n.vel * t;
      drawDial(ctx, n.at, threshold);
    });
  }, [still, threshold]);
  return <canvas ref={ref} width={DIAL_W} height={DIAL_H} aria-hidden className="pixelated block h-[90px] w-40 shrink-0 max-[22.5rem]:h-[67.5px] max-[22.5rem]:w-30 max-md:[@media(max-height:43rem)]:h-[67.5px] max-md:[@media(max-height:43rem)]:w-30 short:h-[67.5px] short:w-30" />;
}

function Meter() {
  const item = useMail((v) => v.item);
  const phase = useMail((v) => v.phase);
  const threshold = useMail((v) => v.threshold);
  const done = !!item && stamped(phase);

  let note = `${percent(threshold)} or more is spam`;
  let right: boolean | null = null;
  if (done) {
    const { source, verdict } = item.result;
    if (source !== "model") note = source === "mock" ? "Practice rule, no model" : "Backup rule made this call";
    else if (item.truth) {
      right = item.truth.label === verdict;
      note = right ? "Robot was right" : `Wrong, this was ${item.truth.label === "spam" ? "spam" : "safe"}`;
    } else note = "No answer key. You be the judge.";
  }
  const Mark = right ? CheckIcon : XIcon;

  return (
    <div className="flex items-center gap-3 border-(length:--s) border-inkpad bg-plaster p-2 md:flex-col md:items-stretch md:justify-between md:gap-1.5">
      <div className="md:mx-auto">
        <Dial />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 md:flex-none">
        <p
          className={cn(
            "bg-led-dots flex h-9 items-center justify-center border-2 border-inkpad font-pixel text-2xl tabular-nums",
            !done ? "text-badge" : item.result.verdict === "spam" ? "text-coral" : "text-mint",
          )}
        >
          <span className="sr-only">Spam chance: </span>
          {done ? percent(item.result.p_spam, item.result.source === "model" ? threshold : undefined) : <span className={cn(phase === "read" && "motion-safe:animate-blink")}>--</span>}
        </p>
        {/* dua baris dicadangkan, jadi panelnya tidak naik-turun */}
        <p className={cn("flex min-h-[2lh] items-center justify-center gap-1.5 text-xs leading-snug text-pretty md:text-center md:text-sm", right === false && "text-seal")}>
          {right !== null && <Mark aria-hidden weight="bold" className={cn("size-4 shrink-0", right && "text-slot")} />}
          <span>{note}</span>
        </p>
      </div>
    </div>
  );
}

/* ── monitor ───────────────────────────────────────────────────────────── */

/**
 * Monitor di atas pemindai: permukaan ban diperbesar, jadi surat yang kecil di ban terbaca di
 * sini dengan gerakan yang sama (masuk dari kiri, dibaca, dicap, keluar ke kanan).
 */
export function MailMonitor({ className }: { className?: string }) {
  const item = useMail((v) => v.item);
  const ready = useMail((v) => v.ready);
  const down = useMail((v) => v.link === "down");
  const problem = useMail((v) => v.problem);
  const moving = useMail((v) => v.phase === "arrive" || v.phase === "leave");
  return (
    <section
      aria-labelledby="mail-scanner"
      data-monitor
      className={cn(
        "relative border-(length:--s) border-inkpad bg-iron p-[calc(2*var(--s))] shadow-[inset_0_var(--s)_0_0_var(--color-chrome),calc(2*var(--s))_calc(2*var(--s))_0_0_rgb(90_58_31/0.2)]",
        className,
      )}
    >
      <h3 id="mail-scanner" className="sr-only">
        Under the scanner
      </h3>
      <Caption />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-[calc(2*var(--s))] md:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="relative h-[clamp(9.25rem,100svh-33.75rem,17rem)] overflow-hidden border-(length:--s) border-inkpad bg-belt md:h-[11.75rem] md:[@media(min-height:54rem)_and_(max-height:59.99rem)]:h-[13.75rem] md:tall:h-[clamp(15rem,100svh-48rem,20rem)] lg:tall:h-[clamp(16rem,100svh-46rem,20rem)] short:h-[9.75rem]">
          <i aria-hidden className={cn("bg-treads absolute inset-y-0 -left-[25%] w-[150%]", moving && "motion-safe:animate-belt")} />
          {item && !down && <Letter key={item.seq} item={item} />}
          {(!ready || down) && (
            <div className="absolute inset-0 grid place-items-center p-1.5">
              <div className="flex max-w-sm flex-col items-center gap-2 border-(length:--s) border-inkpad bg-letter p-3 text-center">
                {down ? (
                  <>
                    <p className="font-pixel text-base">Mailroom closed</p>
                    <p className="text-sm text-pretty text-muted-foreground">{problem}</p>
                    <PixelButton onClick={() => getMail().retry()} className="mr-1">
                      Try again
                    </PixelButton>
                  </>
                ) : (
                  <>
                    <p className="font-pixel text-sm">Warming up the scanner</p>
                    <div aria-hidden className="relative h-4 w-40 overflow-hidden border-2 border-inkpad bg-plaster">
                      <i className="absolute inset-y-0 left-0 w-1/3 bg-cap motion-safe:animate-scan" />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
        <Meter />
      </div>
    </section>
  );
}
