/**
 * Percakapan dengan Alcyone: satu utas per versi, tersimpan selama tab terbuka (pindah halaman tidak
 * menghapusnya). Juga menentukan suasana hati robotnya dari apa yang sedang terjadi.
 */
import { useSyncExternalStore } from "react";
import type { Mood } from "@/components/alcyone/alcyone";
import { HELLO, NAMES, ask, watchStatus, type Status, type Version } from "@/lib/alcyone/model";

export type Message = {
  id: number;
  mine: boolean;
  text: string;
  /** potongan jawaban terbaru, belum menyatu dengan `text` */
  tail: string;
  /** HH:MM; kosong di HTML dari server, yang tidak tahu jam pengunjung */
  time: string;
  seen: boolean;
  live: boolean;
  failed: boolean;
};

export type ChatState = {
  version: Version;
  status: Status;
  threads: Record<Version, readonly Message[]>;
  busy: Record<Version, boolean>;
  /** reaksi sesaat: melambai, melompat, kagum */
  react: Mood | null;
  typing: boolean;
  /** jawaban yang baru selesai, untuk pembaca layar */
  spoken: string;
};

/** utas lama dipangkas supaya percakapan panjang tetap ringan */
const KEEP = 200;
const POKES: readonly Mood[] = ["love", "wow", "tell", "hello"];
const THANKS = /\b(makasih|terima ?kasih|thanks?|thx|good job|well done|hebat|pintar|keren|i love you)\b/i;

const clock = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
let seq = 0;
const message = (mine: boolean, text: string, more?: Partial<Message>): Message => ({
  id: ++seq, mine, text, tail: "", time: "", seen: true, live: false, failed: false, ...more,
});

const START: ChatState = {
  version: "v2",
  status: "online",
  threads: {
    v2: [message(false, HELLO.v2)],
    v1: [message(false, HELLO.v1)],
  },
  busy: { v2: false, v1: false },
  react: null,
  typing: false,
  spoken: "",
};

class Chat {
  state: ChatState = START;
  private subs = new Set<() => void>();
  private stops: Partial<Record<Version, () => void>> = {};
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pokes = 0;
  /** pertanyaan yang sudah dikirim, untuk dipanggil lagi dengan panah atas */
  readonly sent: string[] = [];

  constructor() {
    const time = clock();
    const stamp = (list: readonly Message[]) => list.map((m) => ({ ...m, time }));
    this.state = { ...START, threads: { v2: stamp(START.threads.v2), v1: stamp(START.threads.v1) } };
    watchStatus((status) => this.set({ status }));
  }

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
  private set(part: Partial<ChatState>) {
    this.state = { ...this.state, ...part };
    for (const fn of this.subs) fn();
  }
  private thread(version: Version, next: (list: readonly Message[]) => readonly Message[]) {
    this.set({ threads: { ...this.state.threads, [version]: next(this.state.threads[version]).slice(-KEEP) } });
  }
  private patch(version: Version, id: number, next: (m: Message) => Partial<Message>) {
    this.thread(version, (list) => list.map((m) => (m.id === id ? { ...m, ...next(m) } : m)));
  }
  private react(mood: Mood, ms: number) {
    clearTimeout(this.timer);
    this.set({ react: mood });
    this.timer = setTimeout(() => this.set({ react: null }), ms);
  }

  get locked() {
    return this.state.status !== "online";
  }

  greet() {
    this.react("hello", 3400);
  }
  poke() {
    if (this.locked || this.state.busy[this.state.version]) return;
    this.react(POKES[this.pokes++ % POKES.length], 2800);
  }
  pick(version: Version) {
    this.set({ version });
  }
  setTyping(typing: boolean) {
    if (typing !== this.state.typing) this.set({ typing });
  }

  /** true kalau pertanyaannya terkirim */
  send(text: string) {
    const question = text.trim();
    const { version, busy } = this.state;
    if (!question || this.locked || busy[version]) return false;
    const mine = message(true, question, { seen: false, time: clock() });
    this.sent.push(question);
    this.set({ react: null });
    this.thread(version, (list) => [...list, mine]);
    this.run(version, mine.id, question);
    return true;
  }
  retry({ id, text }: Message) {
    const { version, busy } = this.state;
    if (this.locked || busy[version]) return;
    this.patch(version, id, () => ({ failed: false, seen: false }));
    this.run(version, id, text);
  }
  stop() {
    this.stops[this.state.version]?.();
  }
  clear() {
    const { version } = this.state;
    this.stop();
    this.thread(version, () => [message(false, HELLO[version], { time: clock() })]);
    this.greet();
  }

  private run(version: Version, mine: number, question: string) {
    const busy = (on: boolean) => this.set({ busy: { ...this.state.busy, [version]: on } });
    let reply: number | null = null;
    const open = () => {
      if (reply !== null) return reply;
      const m = message(false, "", { live: true, time: clock() });
      reply = m.id;
      this.patch(version, mine, () => ({ seen: true }));
      this.thread(version, (list) => [...list, m]);
      return reply;
    };
    /** `cut` = dihentikan pengunjung; yang sudah tertulis tetap tinggal */
    const close = (cut: boolean) => {
      clearTimeout(wait);
      delete this.stops[version];
      const got = this.state.threads[version].find((m) => m.id === reply);
      if (got) {
        const text = got.text + got.tail;
        if (text) this.patch(version, got.id, () => ({ text, tail: "", live: false }));
        else this.thread(version, (list) => list.filter((m) => m.id !== got.id));
        this.set({ spoken: text && `${NAMES[version]}: ${text}` });
        if (text && !cut) this.react(THANKS.test(question) ? "love" : "jump", 2300);
      }
      busy(false);
    };

    busy(true);
    // gelembung kosongnya muncul sedikit lebih dulu: pesannya terbaca, jawabannya sedang dipikirkan
    const wait = setTimeout(open, 450);
    const halt = ask(question, version, {
      onToken: (piece) => {
        const id = open();
        this.patch(version, id, (m) => ({ text: m.text + m.tail, tail: piece }));
      },
      onDone: () => close(false),
      onError: () => {
        close(true);
        this.patch(version, mine, () => ({ failed: true }));
      },
    });
    this.stops[version] = () => {
      halt();
      close(true);
    };
  }
}

let chat: Chat | null = null;
/** Hanya di browser. */
export const getChat = () => (chat ??= new Chat());

/** `pick` harus mengembalikan nilai yang stabil (potongan state, bukan objek baru). */
export function useChat<T>(pick: (s: ChatState) => T): T {
  return useSyncExternalStore(
    (fn) => getChat().subscribe(fn),
    () => pick(getChat().state),
    () => pick(START),
  );
}

export function moodOf(s: ChatState): Mood {
  if (s.status === "offline") return "sleep";
  if (s.status === "connecting") return "read";
  const last = s.threads[s.version].at(-1);
  if (s.busy[s.version]) return last?.live && (last.text || last.tail) ? "write" : "think";
  if (last?.failed) return "oops";
  return s.react ?? (s.typing ? "curious" : "idle");
}
