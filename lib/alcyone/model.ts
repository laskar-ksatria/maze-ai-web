/**
 * Sambungan ke model Alcyone. BELUM terintegrasi: `ask` masih menjawab dengan teks contoh. Saat backend siap,
 * cukup ganti isi `ask` dan `watchStatus`; sisanya (lib/alcyone/chat.ts dan tampilannya) tidak perlu berubah.
 */
export type Version = "v2" | "v1";
export type Status = "online" | "connecting" | "offline";

export const VERSIONS: readonly Version[] = ["v2", "v1"];
export const NAMES: Record<Version, string> = { v2: "Alcyone 2.0", v1: "Alcyone 1.0" };
export const HELLO: Record<Version, string> = {
  v2: "Hi, I'm Alcyone 2.0. I learned to read from Wikipedia, in English and Indonesian.",
  v1: "I'm Alcyone 1.0, the first version. 2.0 came after me.",
};
export const STARTERS = [
  { text: "Apa itu Borobudur?", lang: "id", language: "Indonesian" },
  { text: "Ceritakan tentang kucing", lang: "id", language: "Indonesian" },
  { text: "What is the Pleiades?", lang: "en", language: "English" },
  { text: "Why does the Moon shine?", lang: "en", language: "English" },
] as const;

/** Jawaban contoh. Alcyone 1.0 hanya memakai kalimat pertamanya. */
const SAMPLES: Record<string, [string, string]> = {
  "apa itu borobudur?": ["Borobudur adalah candi Buddha di Magelang, Jawa Tengah.", " Candi ini dibangun pada masa wangsa Syailendra, sekitar abad ke-8 dan ke-9."],
  "ceritakan tentang kucing": ["Kucing adalah mamalia karnivora dari keluarga Felidae.", " Kucing rumah sudah hidup bersama manusia selama ribuan tahun."],
  "what is the pleiades?": ["The Pleiades is an open star cluster in the constellation Taurus.", " Its brightest star is called Alcyone."],
  "why does the moon shine?": ["The Moon does not make its own light.", " It reflects light from the Sun."],
};
const INDONESIAN =
  /\b(apa|siapa|kenapa|mengapa|bagaimana|di ?mana|kapan|yang|itu|ini|adalah|tentang|ceritakan|jelaskan|aku|kamu|saya|halo|makasih|terima kasih)\b/i;

const sampleAnswer = (question: string, version: Version) => {
  const hit = SAMPLES[question.trim().toLowerCase()];
  if (hit) return version === "v1" ? hit[0] : hit.join("");
  return INDONESIAN.test(question)
    ? "Ini contoh jawaban. Jawaban asli Alcyone akan muncul di sini."
    : "This is a sample reply. Alcyone's real answer will appear here.";
};

/** Untuk melihat tiap keadaan tanpa backend: /alcyone?status=offline, ?status=connecting, atau ?status=fails. */
const preview = () => new URLSearchParams(window.location.search).get("status");

export function watchStatus(onStatus: (status: Status) => void) {
  const want = preview();
  onStatus(want === "offline" || want === "connecting" ? want : "online");
}

export type Answer = {
  /** tiap potongan jawaban yang baru datang */
  onToken: (piece: string) => void;
  onDone: () => void;
  onError: () => void;
};

/** Bertanya ke model. Mengembalikan fungsi untuk menghentikannya. */
export function ask(question: string, version: Version, { onToken, onDone, onError }: Answer): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => clearTimeout(timer);
  if (preview() === "fails") {
    timer = setTimeout(onError, 700);
    return stop;
  }
  const reply = sampleAnswer(question, version);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    timer = setTimeout(() => {
      onToken(reply);
      onDone();
    }, 600);
    return stop;
  }
  const pieces = reply.match(/\s?\S{1,5}/g) ?? [reply];
  let i = 0;
  const step = () => {
    if (i >= pieces.length) return onDone();
    onToken(pieces[i++]);
    timer = setTimeout(step, 60 + ((i * 37) % 70));
  };
  timer = setTimeout(step, 1500);
  return stop;
}
