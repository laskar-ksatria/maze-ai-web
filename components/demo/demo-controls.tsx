"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PixelButton } from "@/components/ui/pixel-button";
import { PixelIcon } from "@/components/kit/pixel-icon";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LogViewer } from "@/components/demo/demo-log";
import { FarmButtons } from "@/components/farm/farm-controls";
import { track } from "@/lib/analytics";
import { useGameResult, useGameSnapshot, useGameStatus, useReducedMotion, useSection } from "@/lib/hooks";
import {
  getGame,
  isBusyStatus,
  isPlayingStatus,
  type Difficulty,
  type Result,
  type Status,
  type Walk,
} from "@/lib/maze/game";

/** Tombol utama berganti peran mengikuti alur: generate → (fetch) → play → (selesai) labirin baru. */
const PRIMARY: Record<Status, { label: string; aria: string; icon: "dice" | "play" | "busy" }> = {
  empty: { label: "Generate maze", aria: "Generate a new random maze", icon: "dice" },
  loading: { label: "Loading…", aria: "Fetching a maze from the server", icon: "busy" },
  error: { label: "Try again", aria: "Try generating a maze again", icon: "dice" },
  generating: { label: "Carving…", aria: "Generating the maze", icon: "busy" },
  idle: { label: "Play", aria: "Let the AI play this maze", icon: "play" },
  starting: { label: "Starting…", aria: "Starting the run", icon: "busy" },
  running: { label: "Running…", aria: "The AI is playing", icon: "busy" },
  stopping: { label: "Stopping…", aria: "Stopping the run", icon: "busy" },
  done: { label: "New maze", aria: "Generate a new random maze", icon: "dice" },
  expired: { label: "New maze", aria: "Generate a new random maze", icon: "dice" },
};

export const OUTCOME: Record<Result["reason"], { label: string; tone: string }> = {
  exit: { label: "escaped", tone: "text-mint" },
  stopped: { label: "stopped", tone: "text-sand" },
  limit: { label: "gave up", tone: "text-coral" },
  error: { label: "model error", tone: "text-coral" },
  interrupted: { label: "interrupted", tone: "text-coral" },
};

export function useDemoActions() {
  const status = useGameStatus();
  const reduce = useReducedMotion();

  const primary = (reveal = false) => {
    const game = getGame();
    if (isBusyStatus(game.status)) return;
    if (reveal) {
      // dari bar bawah: bawa demo ke layar dulu supaya prosesnya terlihat
      const title = document.getElementById("demo-title");
      if (title && title.getBoundingClientRect().top > window.innerHeight * 0.5) {
        document.getElementById("demo")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    }
    if (game.status === "idle") {
      track("maze_play", { difficulty: game.difficulty ?? "default", mode: game.walkChoice });
      void game.play();
    } else {
      track("maze_generate", { difficulty: game.choice ?? "default" });
      void game.generate(!reduce);
    }
  };
  const reset = () => getGame().reset();
  const stop = () => void getGame().stop();

  return { status, primary, reset, stop };
}

function PlayResetButtons({ reveal = false, className }: { reveal?: boolean; className?: string }) {
  const { status, primary, reset, stop } = useDemoActions();
  const busy = isBusyStatus(status);
  const playing = status === "starting" || status === "running" || status === "stopping";
  const p = PRIMARY[status];

  return (
    <div className={cn("flex gap-3", className)}>
      {playing ? (
        <PixelButton
          tone="secondary"
          onClick={stop}
          aria-disabled={status !== "running" || undefined}
          aria-label="Stop: end this run now"
          className="mr-1 aria-disabled:cursor-default aria-disabled:opacity-60"
        >
          <PixelIcon name="stop" />
          Stop
        </PixelButton>
      ) : (
        <PixelButton
          tone="secondary"
          onClick={reset}
          disabled={status === "empty"}
          aria-label="Reset: clear the maze and start over"
          className="mr-1"
        >
          <PixelIcon name="brain" />
          {/* layar 320 px: cukup ikon, supaya tombol utama tidak terpotong */}
          <span className="max-[22.5rem]:hidden">Reset</span>
        </PixelButton>
      )}
      <PixelButton
        onClick={() => primary(reveal)}
        aria-disabled={busy || undefined}
        aria-label={p.aria}
        className="mr-1 flex-1 aria-disabled:cursor-default sm:flex-none"
        // min-h-13 = tinggi dengan ikon pixel, supaya tidak menyusut saat "Carving…"/"Running…"
        faceClassName="min-h-13 sm:min-w-52"
      >
        {p.icon === "busy" ? (
          <i aria-hidden className="size-2.5 bg-ink motion-safe:animate-blink" />
        ) : (
          <PixelIcon name={p.icon} />
        )}
        {p.label}
      </PixelButton>
    </div>
  );
}

/**
 * "walls N": jumlah tabrakan dinding, dihitung dari event `bump` saat animasinya diputar.
 * Angka merah setelah tabrakan pertama, dan tersentak setiap ada tabrakan baru.
 */
function WallHits({ value }: { value: number }) {
  // nilai sebelumnya disimpan di state (bukan efek) supaya tidak tersentak saat pertama tampil
  const [seen, setSeen] = useState(value);
  const [pulse, setPulse] = useState(0);
  if (value !== seen) {
    setSeen(value);
    if (value > seen) setPulse(pulse + 1);
  }
  return (
    <>
      {" · walls "}
      <span
        key={pulse}
        className={cn("inline-block", value ? "text-coral" : "text-sand", pulse > 0 && "motion-safe:animate-wall-hit")}
      >
        {value}
      </span>
    </>
  );
}

/** Teks status ringkas di kiri baris kontrol. */
function StatusText() {
  const snap = useGameSnapshot();
  const result = useGameResult();
  const steps = (tail: ReactNode, walls = true) => (
    <>
      steps <span className="text-sand">{snap.steps}</span>
      {walls && <WallHits value={snap.wallHits} />}
      {tail}
    </>
  );

  switch (snap.status) {
    case "empty":
      return "no maze yet";
    case "loading":
      return <span className="text-amber">fetching maze…</span>;
    case "error":
      return <span className="text-coral">something went wrong</span>;
    case "generating":
      return <span className="text-amber">carving maze…</span>;
    case "expired":
      return <span className="text-dusk">maze expired</span>;
    case "idle":
      return steps(<span className="text-amber"> · ready</span>, false);
    case "starting":
      return steps(<span className="text-amber"> · starting…</span>);
    case "stopping":
      return steps(<span className="text-amber"> · stopping…</span>);
    case "running":
      return steps(
        snap.link === "reconnecting" ? (
          <span className="text-coral"> · reconnecting…</span>
        ) : snap.waiting !== null ? (
          <span className="text-amber"> · in line #{snap.waiting}</span>
        ) : (
          <span className="text-mint"> · live</span>
        ),
      );
    case "done":
      return steps(result && <span className={OUTCOME[result.reason].tone}> · {OUTCOME[result.reason].label}</span>);
  }
}

const DIFFICULTY: Record<Difficulty, { label: string; hint: string }> = {
  normal: { label: "Normal", hint: "fewer forks, longer walks" },
  hard: { label: "Hard", hint: "more forks and dead ends" },
};

const WALK: Record<Walk, { label: string; hint: string }> = {
  corridor: { label: "Corridor", hint: "one model call per corridor" },
  cell: { label: "Per cell", hint: "one model call per cell · beta" },
};

const OPTION_ITEM =
  "h-11 min-w-11 border-2 border-wall bg-panel px-3 font-pixel text-xs text-sand hover:border-amber hover:bg-panel hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber active:scale-95 data-[state=on]:border-amber data-[state=on]:bg-amber data-[state=on]:text-ink";

/** Satu pilihan berlabel. Mobile: label dan toggle ikut grid induk supaya toggle sejajar. */
function Option<T extends string>({
  id,
  label,
  value,
  items,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: T | "";
  items: Record<T, { label: string }>;
  disabled: boolean;
  onChange: (v: T) => void;
}) {
  return (
    <div className="contents sm:flex sm:items-center sm:gap-3">
      <span id={id} className="font-pixel text-sm text-sand">
        {label}
      </span>
      <ToggleGroup
        type="single"
        value={value}
        onValueChange={(v) => v && onChange(v as T)}
        aria-labelledby={id}
        disabled={disabled}
        spacing={1}
      >
        {(Object.keys(items) as T[]).map((k) => (
          <ToggleGroupItem key={k} value={k} className={OPTION_ITEM}>
            {items[k].label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/**
 * Pilihan sebelum main: difficulty (dipakai saat map dibuat) dan mode jalan (dipakai saat Play).
 * Difficulty menampilkan pilihan pengunjung, atau difficulty map dari server bila pengunjung
 * belum memilih. Selama game berjalan, mode menampilkan mode game itu. Keduanya terkunci
 * selama map dimuat atau dimainkan.
 */
function RunOptions() {
  const snap = useGameSnapshot();
  const reduce = useReducedMotion();
  const busy = isBusyStatus(snap.status);
  const difficulty = snap.choice ?? (snap.hasMap ? snap.difficulty : null) ?? "";
  const walk = (isPlayingStatus(snap.status) && snap.walk) || snap.walkChoice;
  const shape =
    snap.hasMap && snap.junctions !== null
      ? `${snap.junctions} junctions${snap.deadEnds !== null ? ` · ${snap.deadEnds} dead ends` : ""}`
      : null;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-8">
      <div className="grid grid-cols-[auto_auto] items-center justify-start gap-x-3 gap-y-2 sm:flex sm:gap-x-6">
        <Option
          id="difficulty-label"
          label="Difficulty"
          value={difficulty}
          items={DIFFICULTY}
          disabled={busy}
          onChange={(d) => getGame().setDifficulty(d, !reduce)}
        />
        <Option
          id="walk-label"
          label="Mode"
          value={walk}
          items={WALK}
          disabled={busy}
          onChange={(w) => getGame().setWalk(w)}
        />
      </div>
      <div className="text-sm text-muted-foreground tabular-nums lg:text-right">
        <p>{shape ?? (difficulty ? DIFFICULTY[difficulty].hint : "the server picks until you choose")}</p>
        <p>{WALK[walk].hint}</p>
      </div>
    </div>
  );
}

/**
 * Atas demo. Baris 1: status di kiri; kanan = tombol Logs (+ Reset/Stop & aksi utama di desktop;
 * di mobile keduanya di bar bawah). Baris 2: difficulty dan mode.
 */
export function DemoControls() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-6">
        <p className="min-w-0 font-mono text-sm text-muted-foreground tabular-nums" aria-live="off">
          <StatusText />
        </p>
        <div className="flex shrink-0 items-center gap-3">
          <LogViewer />
          <PlayResetButtons className="hidden md:flex" />
        </div>
      </div>
      <RunOptions />
    </div>
  );
}

/**
 * Bar bawah khusus mobile: aksi utama di jangkauan jempol. Tombol kebun di section Farm (tema
 * siang), berganti ke tombol labirin di section Maze (tema malam). Hero punya tombolnya sendiri.
 */
export function DemoBar() {
  const section = useSection();
  const shown = section === "maze" || section === "farm";
  // isi terakhir dipertahankan selama bar meluncur keluar
  const [last, setLast] = useState<"maze" | "farm">("farm");
  if (shown && section !== last) setLast(section);
  return (
    <div
      inert={!shown}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t-2 border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[translate] duration-300 ease-out-expo motion-reduce:transition-none md:hidden",
        last === "farm" && "day border-t-3",
        !shown && "translate-y-full",
      )}
    >
      {last === "farm" ? <FarmButtons /> : <PlayResetButtons reveal />}
    </div>
  );
}
