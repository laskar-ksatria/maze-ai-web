"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Alcyone, AlcyoneOne, BlankBook, type Mood } from "@/components/alcyone/alcyone";
import { Traveller } from "@/components/site/page-wipe";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getChat, moodOf, useChat, type Message } from "@/lib/alcyone/chat";
import { HELLO, NAMES, STARTERS, VERSIONS, type Status, type Version } from "@/lib/alcyone/model";
import { revealEnd } from "@/lib/site/scroll";
import { cn } from "@/lib/utils";

const DOING: Record<Mood, string> = {
  idle: "is waiting",
  hello: "is waving",
  think: "is thinking",
  write: "is writing an answer",
  jump: "is happy",
  oops: "is sad, the answer failed",
  read: "is reading while it connects",
  sleep: "is asleep",
  love: "feels loved",
  wow: "is amazed",
  tell: "is telling a story",
  curious: "is watching you type",
};
const DOT: Record<Status, { label: string; look: string; sub: string }> = {
  online: { label: "Online", look: "border-awake bg-awake", sub: "" },
  connecting: { label: "Connecting", look: "border-lamplight motion-safe:animate-pulse-px", sub: "connecting…" },
  offline: { label: "Offline", look: "border-haze", sub: "offline" },
};
const NOTE: Record<Status, string> = {
  online: "",
  connecting: "Connecting to Alcyone…",
  offline: "Alcyone is offline right now. Try again in a little while.",
};
const HINT: Record<Status, string> = { online: "Ask Alcyone anything", connecting: "Connecting…", offline: "Offline" };

/** Percakapan dimulai: seluruh jendela chat naik ke layar. */
const showWindow = (from: Element) => {
  const el = from.closest("[data-window]");
  if (el) revealEnd(el);
};

/** Jarak ke dasar (px) yang masih dianggap sedang membaca pesan terbaru. */
const NEAR_END = 40;
const row = "block h-auto min-w-0 border-0 border-l-5 border-transparent text-left font-normal text-foreground hover:bg-accent active:not-aria-[haspopup]:translate-y-0 active:bg-accent dark:hover:bg-accent focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** Jendela chat dengan Alcyone berdiri di atasnya. Datanya dari lib/alcyone/chat.ts. */
export function ChatWindow() {
  const input = useRef<HTMLInputElement>(null);
  const version = useChat((s) => s.version);

  useEffect(() => getChat().greet(), []);

  return (
    <div className="relative mt-7 md:[@media(max-height:56rem)]:mt-3">
      <Mascot />
      <div data-window className="overflow-clip rounded-frame border-4 border-frame bg-card shadow-frame outline-3 outline-frame-low">
        <div className="flex min-h-13 items-center gap-2.5 bg-titlebar pr-2.5 pl-4 max-[22.5rem]:gap-1.5 max-[22.5rem]:pr-1 max-[22.5rem]:pl-3 md:pl-5.5">
          <i aria-hidden className="size-3.5 shrink-0 rounded-full bg-coral" />
          <i aria-hidden className="size-3.5 shrink-0 rounded-full bg-lamplight" />
          <i aria-hidden className="size-3.5 shrink-0 rounded-full bg-awake" />
          <span className="ml-1.5 min-w-0 truncate font-medium text-moonlit md:ml-2.5 md:text-lg">alcyone-chat</span>
          <Button
            variant="ghost"
            className="ml-auto h-11 px-2.5 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:text-foreground dark:hover:bg-transparent"
            onClick={() => {
              getChat().clear();
              input.current?.focus({ preventScroll: true });
            }}
          >
            Clear<span className="max-[22.5rem]:sr-only"> chat</span>
          </Button>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-3 pt-3.5 md:grid-cols-[18.5rem_minmax(0,1fr)] md:px-6 md:pt-6.5">
          {/* h-0 + min-h-full: tingginya mengikuti daftar pesan, bukan sebaliknya */}
          <div className="contents md:flex md:h-0 md:min-h-full md:min-w-0 md:flex-col md:border-2 md:border-border">
            <div role="group" aria-label="Choose a version" className="order-1 grid grid-cols-2 border-2 border-border md:flex md:shrink-0 md:flex-col md:border-0">
              {VERSIONS.map((v) => (
                <VersionRow key={v} version={v} current={v === version} />
              ))}
            </div>
            <Starters />
          </div>
          <div className="relative order-2 min-w-0 border-2 border-lamp">
            <span aria-hidden className="absolute -top-3.5 left-5 z-1 bg-card px-2.5 text-lg leading-6 font-bold text-lamp">
              {NAMES[version]}
            </span>
            {/* key: tiap versi membuka utasnya sendiri dari pesan terakhir */}
            <Log key={version} version={version} />
          </div>
        </div>
        <Prompt key={version} input={input} />
      </div>
      <Spoken />
    </div>
  );
}

/** Robotnya: geraknya mengikuti isi chat. Diketuk, ia bereaksi. */
function Mascot() {
  const version = useChat((s) => s.version);
  const mood = useChat(moodOf);
  const locked = useChat((s) => s.status !== "online");
  const old = version === "v1";
  return (
    <div className="pointer-events-none absolute right-1.5 bottom-full z-2 h-29 w-32 md:right-6.5 md:h-[9.9375rem] md:w-44 md:[@media(max-height:56rem)]:h-33 md:[@media(max-height:56rem)]:w-36.5">
      <Traveller robot="alcyone">
        <span className="block aspect-square w-full">
          <span key={version} className="block motion-safe:animate-log-in">
            {old ? <AlcyoneOne /> : <Alcyone mood={mood} />}
          </span>
        </span>
      </Traveller>
      <button
        type="button"
        disabled={old || locked}
        onClick={() => getChat().poke()}
        aria-label={`Say hi to ${NAMES[version]}. It ${old ? "is waiting" : DOING[mood]}.`}
        className="pointer-events-auto absolute inset-y-0 right-[19%] left-[18%] cursor-pointer focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none"
      />
    </div>
  );
}

function VersionRow({ version, current }: { version: Version; current: boolean }) {
  const dot = DOT[useChat((s) => s.status)];
  const busy = useChat((s) => s.busy[version]);
  const last = useChat((s) => s.threads[version].at(-1));
  return (
    <Button
      variant="ghost"
      aria-current={current}
      onClick={() => getChat().pick(version)}
      className={cn(row, "py-2.5 pr-2.5 pl-2 max-[22.5rem]:pr-1 md:py-3.5 md:pr-4.5 md:pl-3.5", current && "border-lamp bg-quilt hover:bg-quilt active:bg-quilt dark:hover:bg-quilt")}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-base font-bold max-[22.5rem]:text-sm md:text-lg md:leading-6">{NAMES[version]}</span>
        <span role="img" aria-label={dot.label} className={cn("size-3 shrink-0 rounded-full border-2 max-[22.5rem]:hidden", dot.look)} />
      </span>
      <span className={cn("mt-1 block truncate text-sm", current ? "text-moonlit" : "text-muted-foreground")}>
        {dot.sub || (busy ? "typing…" : `${last?.mine ? "You: " : ""}${last?.text ?? ""}`)}
      </span>
    </Button>
  );
}

function Starters() {
  const locked = useChat((s) => s.status !== "online" || s.busy[s.version]);
  return (
    <div
      role="group"
      aria-label="Try asking"
      className="order-3 -mt-2 flex gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] md:mt-0 md:min-h-0 md:flex-col md:gap-0 md:overflow-x-hidden md:overflow-y-auto md:border-t-2 md:border-muted md:pb-1.5"
      data-lenis-prevent
    >
      <span aria-hidden className="hidden px-4.5 pt-3.5 pb-1.5 text-sm text-muted-foreground md:block">
        Try asking
      </span>
      {STARTERS.map(({ text, lang, language }) => (
        <Button
          key={text}
          variant="ghost"
          disabled={locked}
          onClick={(e) => {
            if (getChat().send(text)) showWindow(e.currentTarget);
          }}
          className={cn(row, "border-2 border-border px-3 py-1.5 md:min-h-11 md:border-0 md:border-l-5 md:border-transparent md:py-2 md:pr-4.5 md:pl-3.5")}
        >
          <span lang={lang} className="block truncate text-base font-medium">
            {text}
          </span>
          <span className="mt-0.5 block truncate text-sm text-muted-foreground">{language}</span>
        </Button>
      ))}
    </div>
  );
}

function Log({ version }: { version: Version }) {
  const list = useChat((s) => s.threads[version]);
  const note = NOTE[useChat((s) => s.status)];
  const empty = !list.some((m) => m.mine);
  const box = useRef<HTMLDivElement>(null);
  /** ikut turun hanya selama pengunjung berada di dasar; kalau ia menggulir ke atas, jangan ditarik */
  const stick = useRef(true);
  const mine = list.findLast((m) => m.mine)?.id;
  const known = useRef(mine);

  useLayoutEffect(() => {
    // pertanyaan baru selalu terlihat
    if (known.current !== mine) stick.current = true;
    known.current = mine;
    const el = box.current;
    if (el && stick.current) el.scrollTop = empty ? 0 : el.scrollHeight;
  }, [list, mine, note, empty]);
  useEffect(() => {
    const el = box.current;
    if (!el || empty) return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [empty]);

  return (
    <div
      ref={box}
      role="log"
      aria-live="off"
      aria-label={`Chat with ${NAMES[version]}`}
      tabIndex={0}
      data-lenis-prevent
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END;
      }}
      className="mt-3 flex h-(--log) flex-col gap-4.5 overflow-y-auto px-3 pt-3 pb-4 [scrollbar-color:var(--color-hem)_transparent] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:px-5.5 md:pt-4 md:pb-5.5"
    >
      {empty ? (
        <Empty version={version} note={note} />
      ) : (
        <>
          {list.map((m) => (
            <Bubble key={m.id} m={m} name={NAMES[version]} />
          ))}
          {note && <p className="mt-1 text-base text-lamplight">{note}</p>}
        </>
      )}
    </div>
  );
}

/** Belum ada pertanyaan: buku ceritanya masih kosong. Begitu pengunjung mengetik, pensilnya mulai menulis. */
function Empty({ version, note }: { version: Version; note: string }) {
  const typing = useChat((s) => s.typing);
  return (
    // sedikit di atas tengah, supaya tetap terlihat saat bagian bawah jendelanya belum tergulir
    <div className="flex flex-1 shrink-0 flex-col items-center text-center before:flex-1 after:flex-2 motion-safe:animate-log-in">
      <BlankBook busy={typing && !note} className={cn("h-24 w-auto max-[22.5rem]:h-20 md:h-36", note && "opacity-50")} />
      <p className="mt-4 font-pixel text-lg md:mt-5 md:text-xl">No questions yet</p>
      <p className="mt-2 max-w-[44ch] text-pretty text-moonlit">{note || HELLO[version]}</p>
      {/* HP pendek: pertanyaan contohnya sudah tepat di bawah kotak ini */}
      {!note && <p className="mt-2 max-w-[44ch] text-pretty text-muted-foreground max-md:[@media(max-height:46rem)]:hidden">Type a question, or pick one from the list.</p>}
    </div>
  );
}

function Bubble({ m, name }: { m: Message; name: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", m.mine ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[min(90%,62ch)] px-3.5 py-2.5 leading-relaxed font-medium wrap-anywhere md:max-w-[min(82%,62ch)] md:px-4.5 md:text-[1.0625rem]",
          m.mine ? "border-r-5 border-awake bg-answer" : "border-l-5 border-lamplight bg-whisper",
        )}
      >
        <span className="sr-only">{m.mine ? "You: " : `${name}: `}</span>
        <span className="whitespace-pre-wrap">{m.text}</span>
        <span className="whitespace-pre-wrap text-lamplight">{m.tail}</span>
        {/* spasi biasa, bukan margin: hilang sendiri saat jamnya turun ke baris baru */}
        {!m.live && " "}
        {m.live ? (
          <span aria-hidden className="ml-0.5 inline-block h-[1.15em] w-[0.6em] bg-lamp align-[-0.2em] motion-safe:animate-blink" />
        ) : (
          <span className={cn("text-sm font-normal whitespace-nowrap text-moonlit", !m.time && "invisible")}>
            {m.time || "00:00"}
            {m.mine && (
              <svg role="img" aria-label={m.seen ? "Read" : "Sent"} viewBox="0 0 18 10" className="ml-2 inline h-2.5 w-4.5 fill-none stroke-current [stroke-width:1.6]">
                <path d="M1 5.5 4 8.5 10.5 1.5" />
                {m.seen && <path d="M8 7.4 9 8.5 15.5 1.5" />}
              </svg>
            )}
          </span>
        )}
      </div>
      {m.failed && (
        <div role="alert" className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm text-destructive">
          <span>Alcyone didn&apos;t answer.</span>
          <Button variant="line" size="line" className="border-destructive text-foreground" onClick={() => getChat().retry(m)}>
            Send again
          </Button>
        </div>
      )}
    </div>
  );
}

let ruler: CanvasRenderingContext2D | null = null;

function Prompt({ input }: { input: RefObject<HTMLInputElement | null> }) {
  const status = useChat((s) => s.status);
  const busy = useChat((s) => s.busy[s.version]);
  const locked = status !== "online";
  const [draft, setDraft] = useState("");
  /** berapa langkah mundur di riwayat pertanyaan */
  const back = useRef(0);
  const cursor = useRef<HTMLSpanElement>(null);

  const write = (text: string) => {
    setDraft(text);
    getChat().setTyping(text.trim() !== "");
  };
  /** Kursor balok mengikuti kursor asli input, yang disembunyikan. */
  const follow = () => {
    const el = input.current;
    if (!el || !cursor.current) return;
    ruler ??= document.createElement("canvas").getContext("2d");
    if (!ruler) return;
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
    ruler.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const at = el.selectionStart ?? el.value.length;
    const x = ruler.measureText(el.value.slice(0, at)).width - el.scrollLeft;
    cursor.current.style.transform = `translateX(${Math.max(0, Math.min(x, el.clientWidth - cursor.current.offsetWidth))}px)`;
    cursor.current.toggleAttribute("data-inside", at < el.value.length);
  };
  useLayoutEffect(follow);
  useEffect(() => () => getChat().setTyping(false), []);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const chat = getChat();
    if (e.key === "Escape" && busy) return chat.stop();
    if (e.key === "Enter" && busy) return e.preventDefault();
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || !chat.sent.length) return;
    e.preventDefault();
    back.current = Math.max(0, Math.min(chat.sent.length, back.current + (e.key === "ArrowUp" ? 1 : -1)));
    write(back.current ? chat.sent[chat.sent.length - back.current] : "");
  };

  return (
    <form
      // menempel di dasar layar selama bagian bawah jendelanya belum terlihat
      className="sticky bottom-0 z-2 bg-card px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:pt-3.5 md:pb-4.5"
      onSubmit={(e) => {
        e.preventDefault();
        const chat = getChat();
        if (busy) return chat.stop();
        if (!chat.send(draft)) return;
        back.current = 0;
        write("");
        showWindow(e.currentTarget);
      }}
    >
      <div className="flex items-center gap-3 border-b-2 border-transparent pl-0.5 focus-within:border-border">
        <span aria-hidden className="shrink-0 text-lg font-bold text-awake">
          &gt;
        </span>
        <div className="group/field relative min-w-0 flex-1 overflow-hidden">
          <span
            ref={cursor}
            aria-hidden
            className={cn(
              "absolute top-[0.6875rem] left-0 h-6.5 w-3 border-2 border-lamp group-focus-within/field:bg-lamp data-inside:opacity-50 motion-safe:group-focus-within/field:animate-blink",
              locked && "hidden",
            )}
          />
          <Input
            ref={input}
            type="text"
            value={draft}
            onChange={(e) => write(e.target.value)}
            onKeyDown={onKeyDown}
            onFocus={(e) => {
              // layar sentuh: keyboard yang terbuka sudah menggeser halamannya sendiri
              if (window.matchMedia("(hover: hover)").matches) showWindow(e.currentTarget);
            }}
            onKeyUp={follow}
            onSelect={follow}
            onScroll={follow}
            disabled={locked}
            placeholder={HINT[status]}
            aria-label="Your message to Alcyone"
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="send"
            maxLength={2000}
            className="relative z-1 h-12 border-0 px-0 text-base font-medium caret-transparent placeholder-shown:indent-5.5 placeholder:font-normal focus-visible:ring-0 disabled:indent-0 disabled:opacity-100 disabled:bg-transparent md:text-lg dark:bg-transparent dark:disabled:bg-transparent"
          />
        </div>
        <Button
          type="submit"
          variant="line"
          size="line"
          disabled={locked}
          className={cn(
            "min-w-18 md:min-w-21",
            busy
              ? "border-destructive text-destructive"
              : draft.trim() && "border-awake bg-answer text-foreground hover:bg-answer-hi active:bg-answer-hi",
          )}
        >
          {busy ? "Stop" : "Send"}
        </Button>
      </div>
    </form>
  );
}

function Spoken() {
  return (
    <p aria-live="polite" className="sr-only">
      {useChat((s) => s.spoken)}
    </p>
  );
}
