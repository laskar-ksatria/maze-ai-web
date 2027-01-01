"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PixelButton } from "@/components/ui/pixel-button";
import { PixelIcon } from "@/components/kit/pixel-icon";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LogViewer } from "@/components/demo/demo-log";
import { track } from "@/lib/analytics";
import { useGameResult, useGameSnapshot, useGameStatus, useReducedMotion } from "@/lib/hooks";
import { glideTo } from "@/lib/site/scroll";
import {
  getGame,
  isBusyStatus,
  type Difficulty,
  type Result,
  type Status,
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
      // dari bar bawah: bawa labirinnya ke layar dulu supaya prosesnya terlihat
      const stage = document.getElementById("maze-stage");
      const box = stage?.getBoundingClientRect();
      if (stage && box && (box.top > window.innerHeight * 0.6 || box.top < -box.width * 0.4)) glideTo(stage);
    }
    if (game.status === "idle") {
      track("maze_play", { difficulty: game.difficulty ?? "default" });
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

export function PlayResetButtons({ reveal = false, className }: { reveal?: boolean; className?: string }) {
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

const OPTION_ITEM =
  "h-11 min-w-11 border-2 border-wall bg-panel px-3 font-pixel text-xs text-sand hover:border-amber hover:bg-panel hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber active:scale-95 data-[state=on]:border-amber data-[state=on]:bg-amber data-[state=on]:text-ink";

/**
 * Difficulty, dipakai saat map dibuat: pilihan pengunjung, atau difficulty map dari server bila
 * pengunjung belum memilih. Terkunci selama map dimuat atau dimainkan.
 */
function RunOptions() {
  const snap = useGameSnapshot();
  const reduce = useReducedMotion();
  const difficulty = snap.choice ?? (snap.hasMap ? snap.difficulty : null) ?? "";
  const shape =
    snap.hasMap && snap.junctions !== null
      ? `${snap.junctions} junctions${snap.deadEnds !== null ? ` · ${snap.deadEnds} dead ends` : ""}`
      : null;

  return (
    <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 xl:contents">
      <div className="flex items-center gap-3 xl:col-start-1 xl:row-span-2 xl:row-start-1">
        <span id="difficulty-label" className="font-pixel text-sm text-sand">
          Difficulty
        </span>
        <ToggleGroup
          type="single"
          value={difficulty}
          onValueChange={(v) => v && getGame().setDifficulty(v as Difficulty, !reduce)}
          aria-labelledby="difficulty-label"
          disabled={isBusyStatus(snap.status)}
          spacing={1}
        >
          {(Object.keys(DIFFICULTY) as Difficulty[]).map((k) => (
            <ToggleGroupItem key={k} value={k} className={OPTION_ITEM}>
              {DIFFICULTY[k].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <p className="min-w-0 text-sm text-muted-foreground tabular-nums xl:col-start-2 xl:row-start-2 xl:self-start">
        {shape ?? (difficulty ? DIFFICULTY[difficulty].hint : "the server picks until you choose")}
      </p>
    </div>
  );
}

/**
 * Atas demo. Mulai xl semuanya satu baris: difficulty, status (dua baris), lalu Logs + Reset/Stop +
 * aksi utama. Di bawah itu: difficulty dulu, lalu status dan tombol; urutan Tab selalu sama dengan yang terlihat. Di mobile Reset dan aksi utama
 * pindah ke bar bawah (ThumbBar).
 */
export function DemoControls() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-4 xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:gap-x-8 xl:gap-y-0">
      <RunOptions />
      <p className="min-w-0 font-mono text-sm text-muted-foreground tabular-nums xl:col-start-2 xl:row-start-1 xl:self-end" aria-live="off">
        <StatusText />
      </p>
      <div className="flex shrink-0 items-center gap-3 xl:col-start-3 xl:row-span-2 xl:row-start-1">
        <LogViewer />
        <PlayResetButtons className="hidden md:flex" />
      </div>
    </div>
  );
}
