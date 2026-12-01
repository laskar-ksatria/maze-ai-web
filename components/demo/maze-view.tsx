"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { PixelCanvas } from "@/components/kit/pixel-canvas";
import { BubbleTail, PixelIcon } from "@/components/kit/pixel-icon";
import { PixelButton } from "@/components/ui/pixel-button";
import { useDemoActions } from "@/components/demo/demo-controls";
import { onTick } from "@/lib/kit/ticker";
import { drawMaze } from "@/lib/maze/draw";
import { H, W, getSim, type SimStatus } from "@/lib/maze/sim";
import { useSimError, useSimStatus } from "@/lib/hooks";

/**
 * Menjalankan simulasi selama labirin digali atau run berjalan. Tidak ada jeda:
 * tetap berjalan walau section di-scroll keluar layar (yang dihemat hanya menggambar).
 */
function useSimDriver() {
  const status = useSimStatus();
  const active = status === "running" || status === "generating";
  useEffect(() => {
    if (!active) return;
    const sim = getSim();
    return onTick((dt) => sim.step(dt), { pre: true });
  }, [active]);
}

type OverlayView = "empty" | "loading" | "error";
const isOverlay = (s: SimStatus): s is OverlayView => s === "empty" || s === "loading" || s === "error";

/**
 * Lapisan di atas "Real world" sebelum labirin ada:
 * empty (ajakan generate) → loading (menunggu backend) → error (coba lagi).
 */
function StageOverlay() {
  const { status, primary } = useDemoActions();
  const error = useSimError();
  const show = isOverlay(status);
  // simpan isi terakhir supaya tidak berganti ke "No maze yet" selama memudar keluar
  const [view, setView] = useState<OverlayView>("empty");
  if (show && view !== status) setView(status);

  return (
    <div
      inert={!show}
      aria-live="polite"
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center transition-[opacity,background-color] duration-300 ease-out motion-reduce:transition-none sm:gap-3",
        view === "loading" ? "bg-ink/50" : "bg-ink/75",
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
          <p className="font-pixel text-base text-coral sm:text-xl">No maze this time</p>
          <p className="max-w-[34ch] text-sm leading-relaxed text-pretty text-sand/80">
            Couldn&apos;t reach the maze server{error ? ` (${error})` : ""}.
          </p>
          <PixelButton onClick={() => primary()} className="mt-1 mr-1">
            <PixelIcon name="dice" />
            Try again
          </PixelButton>
        </>
      ) : (
        <>
          <p className="font-pixel text-base text-amber sm:text-xl">No maze yet</p>
          <p className="max-w-[32ch] text-sm leading-relaxed text-pretty text-sand/80">
            Every visit carves a brand-new maze.
            <span className="hidden sm:inline"> Generate yours, then let the robot learn it.</span>
          </p>
          <PixelButton onClick={() => primary()} className="mt-1 mr-1">
            <PixelIcon name="dice" />
            Generate maze
          </PixelButton>
        </>
      )}
    </div>
  );
}

const HEAD_WAIT: Partial<Record<SimStatus, string>> = {
  empty: "no map yet",
  error: "no map yet",
  loading: "waiting for the maze…",
  generating: "waiting for the maze…",
};

export function MazeView() {
  useSimDriver();
  const status = useSimStatus();
  const wait = HEAD_WAIT[status];

  return (
    <div data-demo-stage className="grid gap-8 lg:grid-cols-2 lg:gap-6">
      <figure className="flex min-w-0 flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm text-sand">Real world</span>
          <span className="text-sm text-muted-foreground">world tileset · 2×</span>
        </figcaption>
        <div data-crt className="relative border-2 border-panel bg-panel p-2 shadow-px sm:p-4">
          <PixelCanvas
            width={W * 16}
            height={H * 16}
            motion="essential"
            label="The real maze with the robot walking through it"
            draw={(ctx, kit, clock) => drawMaze(kit, ctx, getSim(), false, clock)}
            className="h-auto w-full bg-ink"
          />
          <StageOverlay />
        </div>
      </figure>

      <figure className="flex min-w-0 flex-col gap-3">
        <figcaption className="flex items-baseline justify-between gap-3">
          <span className="font-pixel text-sm text-sand">Map in the AI&apos;s head</span>
          <span className="text-sm text-muted-foreground">only cells it already knows</span>
        </figcaption>
        <div className="relative pb-5">
          <div data-crt className="bubble-9 relative">
            <PixelCanvas
              width={W * 16}
              height={H * 16}
              motion="essential"
              label="The part of the maze the AI knows, in blueprint style with fog"
              draw={(ctx, kit, clock) => drawMaze(kit, ctx, getSim(), true, clock)}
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
