"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { PixelCanvas } from "@/components/kit/pixel-canvas";
import { BubbleTail, PixelIcon } from "@/components/kit/pixel-icon";
import { PixelButton } from "@/components/ui/pixel-button";
import { OUTCOME, useDemoActions } from "@/components/demo/demo-controls";
import { track } from "@/lib/analytics";
import { onTick } from "@/lib/kit/ticker";
import { drawMaze } from "@/lib/maze/draw";
import { fmtTime, getGame, type Result, type Server, type Status } from "@/lib/maze/game";
import { useGameProblem, useGameResult, useGameSnapshot, useGameStatus } from "@/lib/hooks";

/**
 * Menjalankan animasi selama labirin digali atau game diputar. Tidak ada jeda:
 * tetap berjalan walau section di-scroll keluar layar (yang dihemat hanya menggambar).
 */
function useGameDriver() {
  const status = useGameStatus();
  const active = status === "generating" || status === "starting" || status === "running" || status === "stopping";
  useEffect(() => {
    if (!active) return;
    const game = getGame();
    return onTick((dt) => game.step(dt), { pre: true });
  }, [active]);

  const result = useGameResult();
  useEffect(() => {
    if (!result) return;
    const game = getGame();
    track("maze_result", {
      result: result.reason,
      steps: result.stats.steps,
      difficulty: game.difficulty ?? "default",
    });
  }, [result]);

  // sekali per halaman: status backend, dan lanjutkan game yang masih berjalan sebelum reload
  useEffect(() => {
    const game = getGame();
    game.restore();
    void game.checkHealth();
  }, []);
}

type OverlayView = "empty" | "loading" | "error" | "expired" | "done";
const OVERLAY = new Set<Status>(["empty", "loading", "error", "expired", "done"]);
const isOverlay = (s: Status): s is OverlayView => OVERLAY.has(s);

const SERVER_NOTE: Partial<Record<Server, string>> = {
  llm_down: "The AI model is offline right now, so new runs may fail.",
  unreachable: "Can't reach the maze server right now.",
};

const RESULT_COPY: Record<Result["reason"], { title: string; body: (r: Result) => string }> = {
  exit: {
    title: "Escaped!",
    body: (r) => `Found the exit in ${r.stats.steps} steps. The shortest route was ${r.shortest}.`,
  },
  stopped: { title: "Run stopped", body: (r) => `Stopped after ${r.stats.steps} steps.` },
  limit: { title: "Gave up", body: () => "The AI got stuck and ran out of moves." },
  error: { title: "Model error", body: () => "The model failed twice in a row, so the run ended." },
  interrupted: { title: "Interrupted", body: () => "The server restarted in the middle of the run." },
};

/**
 * Lapisan di atas "Real world":
 * empty (ajakan generate) → loading (menunggu backend) → error (coba lagi);
 * expired (map tidak dimainkan 2 menit) dan done (hasil, bisa disembunyikan untuk melihat labirin).
 * Di HP tombol utamanya hanya ada di bar bawah, jadi tidak muncul dua kali di layar yang sama.
 */
function StageOverlay({ onHide }: { onHide: () => void }) {
  const { status, primary } = useDemoActions();
  const problem = useGameProblem();
  const result = useGameResult();
  const { server } = useGameSnapshot();
  const [hidden, setHidden] = useState(false);
  const [seen, setSeen] = useState(status);
  // simpan isi terakhir supaya tidak berganti ke "No maze yet" selama memudar keluar
  const [view, setView] = useState<OverlayView>("empty");
  if (seen !== status) {
    setSeen(status);
    setHidden(false);
  }
  if (isOverlay(status) && view !== status) setView(status);
  const show = isOverlay(status) && !(status === "done" && hidden);
  const note = SERVER_NOTE[server];

  return (
    <div
      inert={!show}
      aria-live="polite"
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center transition-[opacity,background-color] duration-300 ease-out motion-reduce:transition-none sm:gap-3",
        view === "loading" ? "bg-ink/50" : view === "done" ? "bg-ink/80" : "bg-ink/75",
        show ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      {view === "loading" ? (
        <>
          <p className="font-pixel text-base text-amber sm:text-xl">Fetching maze</p>
          <div aria-hidden className="relative h-4 w-40 overflow-hidden border-2 border-wall bg-night sm:w-52">
            <i className="absolute inset-y-0 left-0 w-1/3 bg-amber motion-safe:animate-scan" />
          </div>
          <p className="text-sm text-sand/80">Asking the server for a fresh layout…</p>
        </>
      ) : view === "error" ? (
        <>
          <p className="font-pixel text-base text-coral sm:text-xl">{problem?.title ?? "No maze this time"}</p>
          <p className="max-w-[36ch] text-sm leading-relaxed text-pretty break-words text-sand/80">
            {problem?.message ?? "Couldn't reach the maze server."}
          </p>
          <PixelButton onClick={() => primary()} className="mt-1 mr-1 max-md:hidden">
            <PixelIcon name="dice" />
            Try again
          </PixelButton>
        </>
      ) : view === "expired" ? (
        <>
          <p className="font-pixel text-base text-amber sm:text-xl">Maze expired</p>
          <p className="max-w-[34ch] text-sm leading-relaxed text-pretty text-sand/80">
            A maze waits 2 minutes for play. Generate a fresh one.
          </p>
          <PixelButton onClick={() => primary()} className="mt-1 mr-1 max-md:hidden">
            <PixelIcon name="dice" />
            New maze
          </PixelButton>
        </>
      ) : view === "done" && result ? (
        <ResultCard
          result={result}
          onNew={() => primary()}
          onHide={() => {
            setHidden(true);
            onHide();
          }}
        />
      ) : (
        <>
          <p className="font-pixel text-base text-amber sm:text-xl">No maze yet</p>
          <p className="max-w-[32ch] text-sm leading-relaxed text-pretty text-sand/80">
            Every visit carves a brand-new maze.
            <span className="hidden sm:inline"> Generate yours, then let the AI find the exit.</span>
          </p>
          {note && <p className="max-w-[34ch] text-sm leading-relaxed text-pretty text-coral">{note}</p>}
          <PixelButton onClick={() => primary()} className="mt-1 mr-1 max-md:hidden">
            <PixelIcon name="dice" />
            Generate maze
          </PixelButton>
        </>
      )}
    </div>
  );
}

function ResultCard({ result, onNew, onHide }: { result: Result; onNew: () => void; onHide: () => void }) {
  const copy = RESULT_COPY[result.reason];
  const s = result.stats;
  const stats: [string, string][] = [
    ["steps", String(s.steps)],
    ["wall hits", String(s.wall_hits)],
    ["mapped", `${s.mapped_pct}%`],
    // waktu game (300 ms per sel, 380 ms per tabrakan) = yang ditonton pemain; duration_ms hanya waktu server
    ["time", fmtTime(s.game_ms).slice(0, -2)],
  ];
  return (
    <>
      <p className={cn("font-pixel text-base sm:text-2xl", OUTCOME[result.reason].tone)}>{copy.title}</p>
      <p className="hidden max-w-[40ch] text-sm leading-relaxed text-pretty text-sand/80 sm:block">
        {copy.body(result)}
      </p>
      <dl className="grid w-full max-w-sm grid-cols-4 gap-1.5 sm:gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse items-center border-2 border-wall bg-night px-1 py-1 sm:py-1.5">
            <dt className="truncate text-xs text-muted-foreground">{label}</dt>
            <dd className="font-pixel text-sm text-sand tabular-nums sm:text-base">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 flex gap-3">
        <PixelButton tone="secondary" onClick={onHide} className="mr-1" aria-label="Hide the result and look at the maze">
          View maze
        </PixelButton>
        <PixelButton onClick={onNew} className="mr-1 max-md:hidden">
          <PixelIcon name="dice" />
          New maze
        </PixelButton>
      </div>
    </>
  );
}

/**
 * Map siap: seluruh panel "Real world" jadi tombol Play, supaya pemain tidak perlu
 * pindah ke tombol di pojok. Maze tetap terlihat; hanya penanda kecil di tengah.
 */
function PlayPrompt() {
  const { status, primary } = useDemoActions();
  const { difficulty } = useGameSnapshot();
  const show = status === "idle";

  return (
    <button
      type="button"
      onClick={() => primary()}
      inert={!show}
      aria-label={`Play: let the AI find its way out of this ${difficulty ? `${difficulty} ` : ""}maze`}
      className={cn(
        "group/play absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 p-4 outline-none ring-amber/70 ring-inset transition-opacity duration-300 ease-out hover:ring-2 focus-visible:ring-2 motion-reduce:transition-none",
        show ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      <span className="flex items-center gap-2.5 bg-amber py-2 pr-4 pl-2.5 font-pixel text-sm text-ink shadow-px transition-transform duration-100 ease-out group-hover/play:-translate-y-0.5 group-active/play:translate-y-0.5 motion-reduce:transition-none sm:text-base">
        <PixelIcon name="play" />
        <span>
          <span className="pointer-coarse:hidden">Click</span>
          <span className="hidden pointer-coarse:inline">Tap</span> to play
        </span>
      </span>
      {difficulty && (
        <span className="bg-ink/80 px-2 py-0.5 font-pixel text-xs text-sand">{`${difficulty} maze`}</span>
      )}
    </button>
  );
}

const HEAD_WAIT: Partial<Record<Status, string>> = {
  empty: "no map yet",
  error: "no map yet",
  loading: "waiting for the maze…",
  generating: "waiting for the maze…",
};

export function MazeView() {
  useGameDriver();
  const { status, w, h, hasMap } = useGameSnapshot();
  const stage = useRef<HTMLDivElement>(null);
  const wait = hasMap ? undefined : HEAD_WAIT[status];
  const dims = `${w}x${h}`;

  return (
    <div
      id="maze-stage"
      // lg: lebar dibatasi tinggi layar supaya kedua layar utuh terlihat di laptop pendek. 20.5rem = isi di
      // atas labirin (judul ringkas, lihat page.tsx), 21/15 = rasio labirin, 5.5rem = bingkai dan jarak; tidak lebih sempit dari 52rem
      className="mx-auto grid w-full scroll-mt-20 gap-8 outline-none lg:max-w-[max(52rem,calc((100svh_-_20.5rem)_*_2.8_+_5.5rem))] lg:grid-cols-2 lg:gap-6"
    >
      <figure className="flex min-w-0 flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm text-sand">Real world</span>
          <span className="text-sm text-muted-foreground">what you can see</span>
        </figcaption>
        <div
          ref={stage}
          tabIndex={-1}
          data-crt
          className="bubble-9 relative outline-none"
        >
          <PixelCanvas
            width={w * 16}
            height={h * 16}
            redrawKey={dims}
            motion="essential"
            label="The real maze with the robot walking through it"
            draw={(ctx, kit, clock) => drawMaze(kit, ctx, getGame(), false, clock)}
            className="h-auto w-full bg-ink"
          />
          <PlayPrompt />
          <StageOverlay onHide={() => stage.current?.focus()} />
        </div>
      </figure>

      <figure className="flex min-w-0 flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm text-sand">Map in the AI&apos;s head</span>
          <span className="text-sm text-muted-foreground">what it knows so far</span>
        </figcaption>
        <div className="relative pb-5">
          <div data-crt className="bubble-9 relative">
            <PixelCanvas
              width={w * 16}
              height={h * 16}
              redrawKey={dims}
              motion="essential"
              label="The part of the maze the AI knows, in blueprint style with fog"
              draw={(ctx, kit, clock) => drawMaze(kit, ctx, getGame(), true, clock)}
              className="h-auto w-full"
            />
            {wait && (
              <p className="absolute inset-0 grid place-items-center font-pixel text-xs text-dusk sm:text-sm">
                {wait}
              </p>
            )}
          </div>
          <BubbleTail className="absolute bottom-0 left-2" />
        </div>
      </figure>
    </div>
  );
}
