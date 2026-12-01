/**
 * Runtime kit: memuat PNG + JSON Aseprite dari /assets lalu menyediakan
 * helper gambar sprite dan tile ke canvas, persis seperti di blueprint.
 */

export type Frame = { x: number; y: number; w: number; h: number; d: number };
export type SheetKey = "R" | "FX";
export type Tag = { src: SheetKey; fr: Frame[]; total: number };

export type TileIndex = {
  wall: number[];
  floor: number[];
  floorWeights: number[];
  exit: { frames: number[]; duration: number };
  fog: { solid: number; dither: number; edge: Record<"N" | "E" | "S" | "W", number> };
  blueprint: { floor: number[]; wall: number[] };
};

export type Kit = {
  img: { R: HTMLImageElement; T: HTMLImageElement; FX: HTMLImageElement };
  tags: Record<string, Tag>;
  tiles: TileIndex;
};

type AsepriteSheet = {
  frames: { frame: { x: number; y: number; w: number; h: number }; duration: number }[];
  meta: { frameTags: { name: string; from: number; to: number }[] };
};

const BASE = "/assets/";

function loadImage(name: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load assets/${name}`));
    img.src = BASE + name;
  });
}

async function loadJson<T>(name: string): Promise<T> {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`Failed to load assets/${name} (${res.status})`);
  return (await res.json()) as T;
}

function parse(sheet: AsepriteSheet, src: SheetKey) {
  const out: Record<string, Tag> = {};
  for (const t of sheet.meta.frameTags) {
    const fr = sheet.frames
      .slice(t.from, t.to + 1)
      .map((f) => ({ ...f.frame, d: f.duration }));
    out[t.name] = { src, fr, total: fr.reduce((a, f) => a + f.d, 0) };
  }
  return out;
}

let pending: Promise<Kit> | null = null;
let loaded: Kit | null = null;

export function getLoadedKit() {
  return loaded;
}

export function loadKit(): Promise<Kit> {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = (async () => {
      const [R, T, FX, rj, tj, fj] = await Promise.all([
        loadImage("robot.png"),
        loadImage("tileset.png"),
        loadImage("fx.png"),
        loadJson<AsepriteSheet>("robot.json"),
        loadJson<{ tiles: TileIndex }>("tileset.json"),
        loadJson<AsepriteSheet>("fx.json"),
      ]);
      loaded = {
        img: { R, T, FX },
        tags: { ...parse(rj, "R"), ...parse(fj, "FX") },
        tiles: tj.tiles,
      };
      return loaded;
    })().catch((err) => {
      pending = null; // izinkan coba lagi
      throw err;
    });
  }
  return pending;
}

/* ── helper gambar ─────────────────────────────────────────────────────── */

export function frameIndex(tag: Tag, t: number, once = false) {
  let m = once ? Math.min(t, tag.total - 1) : ((t % tag.total) + tag.total) % tag.total;
  for (let i = 0; i < tag.fr.length; i++) {
    if (m < tag.fr[i].d) return i;
    m -= tag.fr[i].d;
  }
  return tag.fr.length - 1;
}

export function spr(
  kit: Kit,
  ctx: CanvasRenderingContext2D,
  name: string,
  t: number,
  x: number,
  y: number,
  s = 1,
  once = false,
) {
  const tag = kit.tags[name];
  if (!tag) return;
  const f = tag.fr[frameIndex(tag, t, once)];
  ctx.drawImage(kit.img[tag.src], f.x, f.y, f.w, f.h, Math.round(x) * s, Math.round(y) * s, f.w * s, f.h * s);
}

export function tile(kit: Kit, ctx: CanvasRenderingContext2D, i: number, x: number, y: number, s = 1) {
  ctx.drawImage(kit.img.T, (i % 16) * 16, Math.floor(i / 16) * 16, 16, 16, x * s, y * s, 16 * s, 16 * s);
}

export function exitFrame(kit: Kit, clock: number) {
  const e = kit.tiles.exit;
  return e.frames[Math.floor(clock / e.duration) % e.frames.length];
}

/** Lantai berbobot 6:2:1:1 dari hash posisi. */
export function floorAt(kit: Kit, x: number, y: number) {
  const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const r = h % 10;
  const f = kit.tiles.floor;
  return f[r < 6 ? 0 : r < 8 ? 1 : r < 9 ? 2 : 3];
}

export function wallMask(n: boolean, e: boolean, s: boolean, w: boolean) {
  return (n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0);
}

/* ── status muat untuk React (useSyncExternalStore) ────────────────────── */

export type KitState =
  | { status: "loading"; kit: null; error: null }
  | { status: "ready"; kit: Kit; error: null }
  | { status: "error"; kit: null; error: string };

const LOADING: KitState = { status: "loading", kit: null, error: null };
let kitState: KitState = LOADING;
const kitSubs = new Set<() => void>();

function setKitState(s: KitState) {
  kitState = s;
  for (const fn of kitSubs) fn();
}

export function subscribeKit(fn: () => void) {
  kitSubs.add(fn);
  return () => {
    kitSubs.delete(fn);
  };
}
export const getKitState = () => kitState;
export const getServerKitState = () => LOADING;

let started = false;
export function ensureKit() {
  if (started) return;
  started = true;
  if (kitState.status === "error") setKitState(LOADING);
  loadKit().then(
    (kit) => setKitState({ status: "ready", kit, error: null }),
    (err: unknown) => {
      started = false;
      setKitState({ status: "error", kit: null, error: err instanceof Error ? err.message : String(err) });
    },
  );
}
