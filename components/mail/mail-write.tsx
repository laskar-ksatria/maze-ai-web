"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PencilSimpleLineIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { PixelButton } from "@/components/ui/pixel-button";
import { WaitingRow, takeBack } from "@/components/mail/mail-ledger";
import { flyToBelt } from "@/components/mail/mail-room";
import { track } from "@/lib/analytics";
import { useMail } from "@/lib/hooks";
import { getMail, place, sendProblem } from "@/lib/mail/store";
import { PostError, countChars, type Sent } from "@/lib/post/api";

/** modelnya turunan Gemma; lisensinya meminta kebijakan ini diteruskan ke pemakai layanan */
const POLICY_URL = "https://ai.google.dev/gemma/prohibited_use_policy";
const MAX_NAME = 20;

/** Tulisan yang belum terkirim, supaya tidak hilang saat drawer tertutup tidak sengaja. */
const draft = { text: "", name: "" };

/** Hitung mundur sampai boleh mengirim lagi; satu jam untuk kartu di meja dan di drawer. */
let readyAt = 0;
const waiters = new Set<() => void>();
function coolDown(sec: number) {
  readyAt = performance.now() + sec * 1000;
  for (const fn of waiters) fn();
}
function useCooldown() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      clearTimeout(timer);
      const sec = Math.max(0, Math.ceil((readyAt - performance.now()) / 1000));
      setLeft(sec);
      if (sec) timer = setTimeout(tick, 250);
    };
    tick();
    waiters.add(tick);
    return () => {
      waiters.delete(tick);
      clearTimeout(timer);
    };
  }, []);
  return left;
}

/**
 * Surat pengunjung untuk ban bersama. Setelah diterima server, suratnya terbang ke tempatnya di
 * antrian. `onSent` (drawer HP) menutup kartunya dulu.
 */
export function WriteCard({ className, onSent }: { className?: string; onSent?: (sent: Sent) => void }) {
  const id = useId();
  const card = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(draft.text);
  const [name, setName] = useState(draft.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { max_chars, cooldown_sec } = useMail((v) => v.limits);
  const closed = useMail((v) => v.link === "down");
  const wait = useCooldown();

  const length = countChars(text);
  const over = length - max_chars;
  const blocked = wait > 0 || busy || closed;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (blocked) return;
    if (!length || over > 0) {
      setError(length ? `Keep it under ${max_chars} characters.` : "Write a message first.");
      area.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const sent = await getMail().send(text, name);
      track("mail_send", { length });
      coolDown(cooldown_sec);
      setText("");
      draft.text = "";
      if (onSent) onSent(sent);
      else
        flyToBelt(sent.id, sent.position, () => {
          const r = card.current?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight };
        });
    } catch (err) {
      if (err instanceof PostError && err.retryAfterSec) coolDown(err.retryAfterSec);
      setError(sendProblem(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={card} onSubmit={submit} noValidate className={cn("airmail-frame border-3 border-inkpad text-base shadow-px shadow-oak/45", className)}>
      <div className="flex h-full flex-col gap-1.5 bg-letter px-3 pt-1.5 pb-1.5 max-md:gap-2 max-md:py-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <label htmlFor={`${id}-text`} className="font-pixel text-sm whitespace-nowrap max-md:py-1">
            Write your own
          </label>
          <div className="flex min-w-0 items-baseline gap-2 border-b-2 border-crease focus-within:border-cap max-md:order-last max-md:w-full">
            <label htmlFor={`${id}-name`} className="text-sm whitespace-nowrap text-muted-foreground">
              Your name
            </label>
            <input
              id={`${id}-name`}
              value={name}
              // sama dengan aturan server: huruf, angka, spasi, _ dan -
              onChange={(e) => {
                const v = e.target.value.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, MAX_NAME);
                draft.name = v;
                setName(v);
              }}
              autoComplete="nickname"
              autoCapitalize="words"
              aria-describedby={`${id}-opt`}
              className="min-h-11 w-40 min-w-0 flex-1 bg-transparent text-base outline-none md:min-h-6 md:pointer-coarse:min-h-11"
            />
            <span id={`${id}-opt`} className="text-sm text-muted-foreground">
              optional
            </span>
          </div>
        </div>
        <div className="flex gap-3 max-md:flex-col">
          <textarea
            ref={area}
            id={`${id}-text`}
            dir="auto"
            value={text}
            onChange={(e) => {
              draft.text = e.target.value;
              setText(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              // seperti kolom pesan: Enter mengirim, Shift+Enter baris baru
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                card.current?.requestSubmit();
              }
            }}
            enterKeyHint="send"
            aria-invalid={over > 0 || !!error}
            aria-describedby={`${id}-note`}
            data-vaul-no-drag
            className="block h-28 w-full min-w-0 flex-1 resize-none bg-[repeating-linear-gradient(transparent_0_24px,var(--color-crease)_24px_26px)] bg-local font-mono text-base leading-6.5 outline-none focus-visible:bg-[repeating-linear-gradient(transparent_0_24px,var(--color-cap)_24px_26px)] max-md:flex-none md:h-13"
          />
          <PixelButton
            type="submit"
            aria-disabled={blocked || undefined}
            // hitung mundurnya untuk mata saja; pembaca layar tidak perlu mendengar tiap detik
            aria-label={wait > 0 ? "Send it, available again in a few seconds" : undefined}
            className="mr-1 mb-1 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
            faceClassName="min-h-12 px-4 whitespace-nowrap tabular-nums md:min-w-28"
          >
            {busy ? "Sending…" : wait > 0 ? `Wait ${wait} s` : "Send it"}
          </PixelButton>
        </div>
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("text-xs leading-snug text-pretty", error ? "text-seal" : "text-muted-foreground")}>
          {closed ? (
            "The belt has stopped, so nothing can be sent right now."
          ) : error ? (
            error
          ) : over > -40 ? (
            <span className={cn("tabular-nums", over > 0 && "text-seal")}>{over > 0 ? `${over} characters too many.` : `${-over} characters left.`}</span>
          ) : (
            <>
              Everyone here will see this. Don&apos;t include personal information.{" "}
              <a
                href={POLICY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap text-foreground underline decoration-chrome underline-offset-2 hover:text-cap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:text-cap"
              >
                Gemma use policy<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </>
          )}
        </p>
      </div>
    </form>
  );
}

/** HP: kartunya di drawer, dibuka dari bar bawah. Setelah terkirim, mesinnya langsung terlihat lagi. */
export function WriteDrawer({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const waiting = useMail((v) => v.waiting);
  const sent = ({ id, position }: Sent) => {
    setOpen(false);
    flyToBelt(id, position, () => ({ x: window.innerWidth / 2, y: window.innerHeight - 60 }), 300);
    toast(`Sent. You're ${place(position)}.`, { action: { label: "Take back", onClick: () => void takeBack(id) } });
  };
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (next) track("panel_open", { panel: "mail_write" });
        setOpen(next);
      }}
      noBodyStyles
      repositionInputs={false}
    >
      <DrawerTrigger asChild>
        <PixelButton className={className} faceClassName="min-h-14 px-3 max-[22.5rem]:px-1.5">
          <PencilSimpleLineIcon aria-hidden weight="bold" className="size-5 max-[22.5rem]:hidden" />
          Write your own
        </PixelButton>
      </DrawerTrigger>
      <DrawerContent className="day mail mail-scale border-t-3 bg-desk pb-[max(1rem,env(safe-area-inset-bottom))] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[94dvh]">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-4 pt-1 pb-1 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <DrawerTitle className="sr-only">Write your own letter</DrawerTitle>
          <DrawerDescription className="bg-letter px-2 py-0.5 text-sm text-inkpad">Joins the line behind the others</DrawerDescription>
          <DrawerClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close" className="-mr-2 size-11 shrink-0 text-inkpad hover:bg-letter/40">
              <XIcon aria-hidden className="size-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-4 pb-3">
          {waiting.length > 0 && (
            <ul aria-label="Your letters in line" className="mr-1 border-3 border-inkpad bg-letter px-3 shadow-px shadow-oak/45">
              {waiting.map((w) => (
                <WaitingRow key={w.id} letter={w} className="h-12 first:border-t-0" />
              ))}
            </ul>
          )}
          <WriteCard className="mr-1" onSent={sent} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
