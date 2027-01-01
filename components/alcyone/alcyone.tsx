import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Alcyone, robot pendongeng dengan topi tidur dan buku cerita. Digambar dari balok-balok kecil dalam kotak
 * 128×128; tiap suasana hati mengganti mata, mulut, dan yang dipegangnya. Geraknya di alcyone.css.
 * Untuk ukuran ≤48 px pakai <Bot name="alcyone">.
 */
export type Mood = "idle" | "hello" | "think" | "write" | "tell" | "jump" | "love" | "wow" | "curious" | "oops" | "read" | "sleep";

/** [x, y, lebar, tinggi, warna, kedalaman balok, tembus pandang] */
type Part = readonly [x: number, y: number, w: number, h: number, color: string, depth?: number, opacity?: number];

const SCREEN = "#07090c";
const LIGHT = "#8fdcff";
const GOLD = "#ffd36b";
const NAVY = "#2d4c86";
const SHELL = "#e6edf6";
const CAP = "#3f7fd1";
const BAND = "#79a6e6";
const CREAM = "#f4f1e8";
const BOOK = "#d99a22";
const SPINE = "#9a6a12";
const PAGE = "#f4efe3";
const LINE = "#c3b9a3";
const PINK = "#ff7fa8";

/** Persegi datar, atau balok dengan sisi atas terang dan sisi kanan gelap bila punya kedalaman. */
function Block({ part: [x, y, w, h, color, d = 0, opacity] }: { part: Part }) {
  if (!d) return <rect x={x} y={y} width={w} height={h} fill={color} fillOpacity={opacity} />;
  const e = +(d * 0.8).toFixed(2);
  return (
    <>
      <path d={`M${x} ${y}l${d} ${-e}h${w}v${h}l${-d} ${e}h${-w}Z`} fill={color} />
      <path d={`M${x} ${y}l${d} ${-e}h${w}l${-d} ${e}Z`} fill="#fff" fillOpacity={0.22} />
      <path d={`M${x + w} ${y}l${d} ${-e}v${h}l${-d} ${e}Z`} fill="#000" fillOpacity={0.35} />
    </>
  );
}
const draw = (parts: readonly Part[]) => parts.map((part, i) => <Block key={i} part={part} />);

/** Cahaya layar: kotak terang dengan pinggiran berpendar. */
const glow = (x: number, y: number, w: number, h: number, color = LIGHT, halo = 0.25): Part[] => [
  [x - 1.5, y - 1.5, w + 3, h + 3, color, 0, halo],
  [x, y, w, h, color],
];
const both = (eye: (x: number) => Part[]) => [...eye(42), ...eye(63)];

const bigEye = (x: number): Part[] => [...glow(x, 54, 11, 11), [x + 2, 56, 2.5, 2.5, "#fff", 0, 0.85], [x + 7.5, 61.5, 1.5, 1.5, "#fff", 0, 0.6]];
const arcEye = (x: number): Part[] => [
  ...glow(x, 59.4, 2.2, 3.5), ...glow(x + 2.2, 57.2, 2.2, 2.2), ...glow(x + 4.4, 55, 2.2, 2.2), ...glow(x + 6.6, 57.2, 2.2, 2.2), ...glow(x + 8.8, 59.4, 2.2, 3.5),
];
const heartEye = (x: number): Part[] => [
  ...glow(x, 54.5, 4.4, 2.2), ...glow(x + 6.6, 54.5, 4.4, 2.2), ...glow(x, 56.7, 11, 4.4), ...glow(x + 2.2, 61.1, 6.6, 2.2), ...glow(x + 4.4, 63.3, 2.2, 2.2),
];
const starEye = (x: number): Part[] => [
  ...glow(x - 1.25, 52.5, 2.5, 14), ...glow(x - 7, 58.25, 14, 2.5), ...glow(x - 2.75, 56.75, 5.5, 5.5), [x - 1, 58.5, 2, 2, "#fff", 0, 0.9],
];

const EYES: Record<Mood, ReactNode> = (() => {
  const open = (
    <>
      <g className="al-eo">{draw(both(bigEye))}</g>
      <g className="al-ec">{draw(both((x) => glow(x, 58.5, 11, 2)))}</g>
    </>
  );
  const happy = draw(both(arcEye));
  return {
    idle: open,
    tell: open,
    hello: happy,
    jump: happy,
    think: <g className="al-look">{draw(both((x) => [...glow(x + 3, 53, 8, 8), [x + 5, 55, 2, 2, "#fff", 0, 0.8]]))}</g>,
    write: <g className="al-follow">{draw(both((x) => [...glow(x, 59, 11, 6), [x + 2, 60.5, 2, 2, "#fff", 0, 0.8]]))}</g>,
    read: <g className="al-scan">{draw(both(bigEye))}</g>,
    curious: <g className="al-look">{draw([...bigEye(42), ...glow(62, 52, 13, 14), [64.5, 54.5, 3, 3, "#fff", 0, 0.85]])}</g>,
    oops: (
      <>
        {draw([...both((x) => glow(x, 57, 11, 8)), [48.5, 55.5, 6, 4, SCREEN], [61.5, 55.5, 6, 4, SCREEN], ...both((x) => [[x + 2, 59.5, 2.5, 2.5, "#fff", 0, 0.8]])])}
        <g className="al-tear">{draw(glow(43.5, 66.5, 2.5, 3.5, "#bfeaff"))}</g>
      </>
    ),
    sleep: draw(both((x) => glow(x, 59, 11, 2, LIGHT, 0.1))),
    wow: [47.5, 68.5].map((x) => (
      <g key={x} className="al-twin" style={{ transformOrigin: `${x}px 59.5px` }}>
        {draw(starEye(x))}
      </g>
    )),
    love: [47.5, 68.5].map((x, i) => (
      <g key={x} className="al-beat" style={{ transformOrigin: `${x}px 60px` }}>
        {draw(heartEye(42 + i * 21))}
      </g>
    )),
  };
})();

const MOUTH: Record<Mood, ReactNode> = (() => {
  const smile = draw([...glow(53.5, 68, 2, 2), ...glow(55.5, 70, 5, 2), ...glow(60.5, 68, 2, 2)]);
  const open = draw([...glow(53.5, 68.5, 9, 2.5), ...glow(55, 71, 6, 2)]);
  const round = draw([...glow(56, 69, 4, 4), [57, 70, 2, 2, SCREEN]]);
  return {
    idle: smile,
    write: smile,
    love: smile,
    read: smile,
    hello: open,
    jump: open,
    tell: (
      <>
        <g className="al-m1">{open}</g>
        <g className="al-m2">{draw(glow(55, 70, 6, 2))}</g>
      </>
    ),
    think: draw(glow(58, 70, 6, 2)),
    wow: round,
    curious: round,
    oops: draw([...glow(53.5, 71, 2, 2), ...glow(55.5, 69, 5, 2), ...glow(60.5, 71, 2, 2)]),
    sleep: <g className="al-puff">{draw([[56.5, 70, 3, 1.5, LIGHT, 0, 0.6]])}</g>,
  };
})();

/** Topi tidur: tiga undakan, ekornya terkulai ke kanan dengan bintang di ujungnya. */
function Cap({ star }: { star: string }) {
  return (
    <>
      {draw([
        [26, 34, 64, 8, CREAM, 10], [32, 24, 52, 10, CAP, 10], [32, 28.5, 52, 2.5, BAND], [40, 16, 38, 8, CAP, 9], [40, 19, 38, 2, BAND], [50, 10, 24, 6, CAP, 8],
      ])}
      <g className="al-tail">
        {draw([[92, 26, 4, 6, CAP, 3], [89, 18, 6, 9, CAP, 4], [89, 21, 6, 2, BAND], [83, 10, 8, 9, CAP, 5], [74, 6, 10, 6, CAP, 6]])}
        <g className="al-star">
          {draw([[89.5, 30, 14, 14, star, 0, 0.1], ...glow(95.25, 30.5, 2.5, 13, star), ...glow(90, 35.75, 13, 2.5, star), ...glow(93.75, 34.25, 5.5, 5.5, star), [95.75, 36.25, 1.5, 1.5, "#fff", 0, 0.9]])}
        </g>
      </g>
    </>
  );
}

const HAND: Part = [33, 88, 6, 7, SHELL, 4];

/** Buku tertutup, sampulnya gugus Pleiades. */
const closedBook = draw([
  [37, 80, 44, 22, BOOK, 5], [37, 80, 3, 22, SPINE], [43, 83.5, 34, 1, SPINE], [43, 97.5, 34, 1, SPINE],
  ...([[50, 92.4], [54, 87.6], [57.2, 94], [66, 86.8], [69.2, 91.6], [64.4, 94]] as const).map(([x, y]): Part => [x, y, 2.4, 2.4, "#fff4d6", 0, 0.85]),
]);
/** Buku terbuka: gambar di kiri, baris tulisan di kanan. */
const openBook: Part[] = [
  [29, 78, 60, 26, BOOK, 4], [31, 79.5, 27, 22.5, PAGE], [60.5, 79.5, 26.5, 22.5, PAGE], [58, 79.5, 2.5, 22.5, SPINE], [36, 82, 8, 9, "#e0a92a"], [39, 81.5, 6, 8, PAGE],
  [48, 84, 1.5, 1.5, "#e0a92a"], [53, 88, 1.5, 1.5, "#e0a92a"], [46, 91, 1.5, 1.5, "#e0a92a"], [32, 96, 25, 5, "#8fb3d9"], [37, 93.5, 11, 2.5, "#8fb3d9"],
];
const LINES = [[83, 21], [85.5, 19], [88, 21], [90.5, 16], [93, 20], [95.5, 12]] as const;

/** tiga baris yang sudah ada, tiga yang sedang ditulis */
const writing = (
  <>
    {draw(LINES.slice(0, 3).map(([y, w]): Part => [63, y, w, 1, LINE]))}
    {LINES.slice(3).map(([y, w], i) => (
      <rect key={y} className={`al-ln${i + 1}`} style={{ transformOrigin: `63px ${y}px` }} x={63} y={y} width={w} height={1} fill="#8d8169" />
    ))}
  </>
);
const pencil = (
  <g transform="rotate(25 74 94)" shapeRendering="geometricPrecision">
    {draw([[72, 67.5, 4, 4, "#f08aa0", 2.5], [72, 71.5, 4, 2, "#b9c0c8", 2.5], [72, 73.5, 4, 16, "#f2c14e", 2.5], [73.5, 73.5, 1, 16, "#000", 0, 0.12]])}
    <path d="M72 89.5h4l-2 4.5Z" fill="#e8c9a0" />
    <path d="M73.3 92.1h1.4l-.7 1.6Z" fill="#2b2b2b" />
  </g>
);

function Hold({ mood }: { mood: Mood }) {
  if (mood === "jump") return null;
  if (mood === "read")
    return (
      <>
        {draw([...openBook, ...LINES.map(([y, w]): Part => [63, y, w, 1, LINE])])}
        <g className="al-page" shapeRendering="geometricPrecision">
          {draw([[60.5, 79.5, 26, 22.5, "#fffaf0"], [63, 83, 21, 1, LINE], [63, 86, 17, 1, LINE], [63, 89, 20, 1, LINE], [63, 92, 14, 1, LINE]])}
        </g>
        {draw([[26, 86, 6, 7, SHELL, 4], [86, 86, 6, 7, SHELL, 4]])}
      </>
    );
  if (mood === "write")
    return (
      <>
        {draw(openBook)}
        {writing}
        {draw([[26, 86, 6, 7, SHELL, 4]])}
        <g className="al-pen">
          {pencil}
          {draw([[77, 78, 6, 7, SHELL, 4]])}
        </g>
      </>
    );
  return (
    <>
      {closedBook}
      <g className="al-core">{draw([[59.6, 87.6, 5.6, 5.6, "#fff4d6", 0, 0.3], [60.4, 88.4, 4, 4, "#fff4d6"]])}</g>
      {draw([HAND])}
      {mood === "hello" ? (
        <g className="al-wave" shapeRendering="geometricPrecision">
          {draw([[80, 76, 6, 13, NAVY, 4], [81.5, 67, 8, 9, SHELL, 5]])}
        </g>
      ) : (
        draw([[80, 88, 6, 7, SHELL, 4]])
      )}
    </>
  );
}

/** [x, y, jari-jari, jeda] */
type Spark = readonly [number, number, number, number];
const sparks = (list: readonly Spark[], color: string, className: string) =>
  list.map(([x, y, r, delay]) => (
    <g key={`${x},${y}`} className={className} style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${delay}s` }}>
      {draw([[x - r / 4, y - r, r / 2, r * 2, color], [x - r, y - r / 4, r * 2, r / 2, color]])}
    </g>
  ));
const twinkles = sparks([[12, 40, 3.9, 0], [116, 62, 3, 0.5], [14, 98, 3, 0.9], [114, 100, 3.6, 0.3], [18, 16, 3, 0.7]], LIGHT, "al-tw");

/** Yang melayang di sekitarnya. */
const AIR: Partial<Record<Mood, ReactNode>> = {
  think: (
    <>
      <g className="al-d1">{draw([[6, 18, 3, 3, LIGHT]])}</g>
      <g className="al-d2">{draw([[12, 12, 4, 4, LIGHT]])}</g>
      <g className="al-d3">{draw([[19, 4, 5, 5, LIGHT]])}</g>
    </>
  ),
  sleep: (
    <>
      <path className="al-z1" d="M8 32h7v2l-4.5 4.5H15v2h-7v-2l4.5-4.5H8z" fill={LIGHT} />
      <path className="al-z2" d="M17 20h5v1.5l-3 3h3V26h-5v-1.5l3-3h-3z" fill={LIGHT} fillOpacity={0.7} />
    </>
  ),
  curious: (
    <g className="al-ask">
      {draw([[10.5, 4, 7.5, 2.5, LIGHT], [8, 6.5, 2.5, 2.5, LIGHT], [18, 6.5, 2.5, 2.5, LIGHT], [18, 9, 2.5, 2.5, LIGHT], [15.5, 11.5, 2.5, 2.5, LIGHT], [13, 14, 2.5, 2.5, LIGHT], [13, 19, 2.5, 2.5, LIGHT]])}
    </g>
  ),
  jump: twinkles,
  wow: twinkles,
  tell: sparks([[18, 78, 3.4, 0], [108, 84, 3, 0.7], [12, 88, 2.4, 1.4], [114, 74, 2.4, 2], [22, 92, 2, 2.5]], "#ffd77a", "al-rise"),
  love: ([[8, 60, 0], [108, 66, 0.9], [14, 84, 1.7]] as const).map(([x, y, delay]) => (
    <g key={x} className="al-rise" style={{ animationDelay: `${delay}s` }}>
      {draw([[x, y, 3, 2, PINK], [x + 5, y, 3, 2, PINK], [x, y + 2, 8, 2, PINK], [x + 1.5, y + 4, 5, 2, PINK], [x + 3, y + 6, 2, 2, PINK]])}
    </g>
  )),
};

const legs = draw([46, 62].flatMap((x): Part[] => [[x, 106, 11, 8, NAVY, 6], [x, 112, 11, 2, CREAM]]));
const head = draw([
  [28, 40, 60, 44, SHELL, 10], [28, 40, 60, 2.5, "#fff", 0, 0.45], [33, 48, 50, 30, "#a9b4c2"], [34, 49, 48, 28, SCREEN],
]);
const cheeks = draw([[36.5, 68, 4, 2, PINK, 0, 0.8], [75.5, 68, 4, 2, PINK, 0, 0.8]]);
/** baju tidur bertabur bintang; saat melompat kedua lengannya terentang */
const torso = (jump: boolean) =>
  draw([
    ...((jump ? [[31, 89, 12, 6, NAVY, 4], [26, 87, 6, 8, SHELL, 4]] : [[36, 86, 7, 10, NAVY, 5]]) as Part[]),
    [43, 84, 32, 22, NAVY, 8],
    ...([[48, 96], [66, 90], [56, 101], [70, 101], [52, 89]] as const).map(([x, y]): Part => [x, y, 1.5, 1.5, "#fff", 0, 0.6]),
    ...((jump ? [[75, 89, 12, 6, NAVY, 4], [87, 87, 6, 8, SHELL, 4]] : [[75, 86, 7, 10, NAVY, 5]]) as Part[]),
  ]);

const starColor = (mood: Mood) => (mood === "think" || mood === "write" || mood === "tell" ? GOLD : mood === "sleep" ? "#7f93bd" : LIGHT);

export function Alcyone({ mood = "idle", className }: { mood?: Mood; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 128 128" shapeRendering="crispEdges" className={cn("al", `al-${mood}`, className)}>
      <g className="al-all">
        {legs}
        <g className="al-bob">
          {torso(mood === "jump")}
          <g className="al-head">
            {head}
            {EYES[mood]}
            {MOUTH[mood]}
            {cheeks}
            <Cap star={starColor(mood)} />
          </g>
          <g className="al-hold">
            <Hold mood={mood} />
          </g>
        </g>
      </g>
      {AIR[mood]}
    </svg>
  );
}

const dust = sparks(
  [[40, 70, 3.4, -0.4], [52, 62, 2.2, -2.1], [63, 72, 2.8, -1.2], [74, 64, 3.8, -2.7], [84, 71, 2.2, -1.7]],
  GOLD,
  "al-rise",
);

/** Buku ceritanya saja, untuk chat yang masih kosong: bintang naik dari halamannya. `busy` = pensilnya menulis. */
export function BlankBook({ busy, className }: { busy: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="26 44 70 62" shapeRendering="crispEdges" className={cn("al", busy && "al-write", className)}>
      {dust}
      {draw(openBook)}
      {busy && (
        <>
          {writing}
          <g className="al-pen">{pencil}</g>
        </>
      )}
    </svg>
  );
}

/** Alcyone 1.0: antena bintang, belum punya topi dan buku. */
const FIRST: readonly Part[] = [
  [47, 103, 7, 7, "#8a97a8", 4], [64, 103, 7, 7, "#8a97a8", 4], [45, 110, 11, 7, "#3f7fd1", 6], [45, 115, 11, 2, "#24508f"],
  [63, 110, 11, 7, "#3f7fd1", 6], [63, 115, 11, 2, "#24508f"], [35, 88, 7, 10, "#c7d0dc", 5], [35.5, 98, 6, 5, "#8a97a8", 4],
  [42, 86, 34, 18, "#dde4ec", 8], [42, 86, 34, 2, "#000", 0, 0.18], [42, 101, 34, 3, "#3f7fd1"], [50, 90, 18, 10, "#a9b4c2"],
  [51, 91, 16, 8, "#07090c"], [52.5, 96, 1.5, 1.5, "#8fdcff", 0, 0.8], [55, 93, 1.5, 1.5, "#8fdcff", 0, 0.8],
  [57, 97, 1.5, 1.5, "#8fdcff", 0, 0.8], [62.5, 92.5, 1.5, 1.5, "#8fdcff", 0, 0.8], [64.5, 95.5, 1.5, 1.5, "#8fdcff", 0, 0.8],
  [61.5, 97, 1.5, 1.5, "#8fdcff", 0, 0.8], [57.5, 92, 5.5, 5.5, "#8fdcff", 0, 0.35], [59, 93.5, 2.5, 2.5, "#8fdcff"],
  [77, 88, 7, 10, "#c7d0dc", 5], [77.5, 98, 6, 5, "#8a97a8", 4], [53, 82, 12, 4, "#8a97a8", 5], [26, 36, 66, 46, "#dde4ec", 10],
  [26, 36, 66, 2.5, "#fff", 0, 0.45], [26, 78, 66, 2, "#000", 0, 0.12], [32, 30, 54, 6, "#dde4ec", 10], [31, 45, 56, 30, "#a9b4c2"],
  [32, 46, 54, 28, "#07090c"], [32, 46, 54, 3, "#fff", 0, 0.05], [19, 49, 7, 16, "#3f7fd1", 4], [20.5, 54, 3, 6, "#8fdcff", 0, 0.9],
  [38.5, 48.5, 16, 16, "#8fdcff", 0, 0.25], [40, 50, 13, 13, "#8fdcff"], [63.5, 48.5, 16, 16, "#8fdcff", 0, 0.25],
  [65, 50, 13, 13, "#8fdcff"], [42.5, 52.5, 3, 3, "#fff", 0, 0.85], [48.5, 58.5, 1.5, 1.5, "#fff", 0, 0.6],
  [67.5, 52.5, 3, 3, "#fff", 0, 0.85], [73.5, 58.5, 1.5, 1.5, "#fff", 0, 0.6], [52.5, 63.5, 5.5, 5.5, "#8fdcff", 0, 0.25],
  [54, 65, 2.5, 2.5, "#8fdcff"], [55, 65.5, 8, 5.5, "#8fdcff", 0, 0.25], [56.5, 67, 5, 2.5, "#8fdcff"],
  [60, 63.5, 5.5, 5.5, "#8fdcff", 0, 0.25], [61.5, 65, 2.5, 2.5, "#8fdcff"], [35, 66, 5, 2.5, "#ff7fa8", 0, 0.75],
  [78, 66, 5, 2.5, "#ff7fa8", 0, 0.75], [98, 42, 5, 14, "#3f7fd1", 3], [98.5, 46, 3, 5, "#8fdcff", 0, 0.9],
  [63, 14, 2.5, 12, "#a9b4c2", 2.5], [60, 23.5, 8.5, 3, "#3f7fd1", 3], [57, 3, 14.5, 12, "#8fdcff", 0, 0.1],
  [61.5, 1, 5.5, 16, "#8fdcff", 0, 0.25], [63, 2.5, 2.5, 13, "#8fdcff"], [56.25, 6.25, 16, 5.5, "#8fdcff", 0, 0.25],
  [57.75, 7.75, 13, 2.5, "#8fdcff"], [60, 4.75, 8.5, 8.5, "#8fdcff", 0, 0.25], [61.5, 6.25, 5.5, 5.5, "#8fdcff"],
  [63.5, 8.25, 1.5, 1.5, "#fff", 0, 0.9],
];

export function AlcyoneOne({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 128 128" shapeRendering="crispEdges" className={cn("al al-one", className)}>
      <g className="al-all">{draw(FIRST)}</g>
    </svg>
  );
}
