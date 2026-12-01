"use client";

import { cn } from "@/lib/utils";
import { PixelButton } from "@/components/ui/pixel-button";
import { PixelIcon } from "@/components/kit/pixel-icon";
import { LogViewer } from "@/components/demo/demo-log";
import { useReducedMotion, useSimSnapshot, useSimStatus } from "@/lib/hooks";
import { getSim, type SimStatus } from "@/lib/maze/sim";

/** Tombol utama berganti peran mengikuti alur: generate → (fetch) → play → (selesai) labirin baru. */
const PRIMARY: Record<SimStatus, { label: string; aria: string; icon: "dice" | "play" | "busy" }> = {
  empty: { label: "Generate maze", aria: "Generate a new random maze", icon: "dice" },
  loading: { label: "Loading…", aria: "Fetching a maze from the server", icon: "busy" },
  error: { label: "Try again", aria: "Try fetching a maze again", icon: "dice" },
  generating: { label: "Carving…", aria: "Generating the maze", icon: "busy" },
  idle: { label: "Play", aria: "Play the demo", icon: "play" },
  running: { label: "Running…", aria: "Demo is running", icon: "busy" },
  done: { label: "New maze", aria: "Generate a new random maze", icon: "dice" },
};

export function useDemoActions() {
  const status = useSimStatus();
  const reduce = useReducedMotion();

  const primary = (reveal = false) => {
    const sim = getSim();
    if (sim.status === "running" || sim.status === "generating" || sim.status === "loading") return;
    if (reveal) {
      // dari bar bawah: bawa demo ke layar dulu supaya prosesnya terlihat
      const demo = document.getElementById("demo");
      if (demo && demo.getBoundingClientRect().top > window.innerHeight * 0.4) {
        demo.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      }
    }
    if (sim.status === "idle") sim.play();
    else void sim.generate(!reduce);
  };
  const reset = () => getSim().reset();

  return { status, primary, reset };
}

function PlayResetButtons({ reveal = false, className }: { reveal?: boolean; className?: string }) {
  const { status, primary, reset } = useDemoActions();
  const busy = status === "running" || status === "generating" || status === "loading";
  const p = PRIMARY[status];

  return (
    <div className={cn("flex gap-3", className)}>
      <PixelButton
        tone="dark"
        onClick={reset}
        disabled={status === "empty"}
        aria-label="Reset: clear the maze and start over"
        className="mr-1"
      >
        <PixelIcon name="brain" />
        Reset
      </PixelButton>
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

/** Baris atas demo: status di kiri; kanan = tombol Logs (+ Reset & aksi utama di desktop; di mobile keduanya di bar bawah). */
export function DemoControls() {
  const snap = useSimSnapshot();
  return (
    <div className="flex items-center justify-between gap-6">
      <p className="font-mono text-sm text-muted-foreground tabular-nums" aria-live="off">
        {snap.status === "empty" ? (
          "no maze yet"
        ) : snap.status === "loading" ? (
          <span className="text-amber">fetching maze…</span>
        ) : snap.status === "error" ? (
          <span className="text-coral">couldn&apos;t load a maze</span>
        ) : snap.status === "generating" ? (
          <span className="text-amber">carving maze…</span>
        ) : (
          <>
            steps <span className="text-sand">{snap.steps}</span>
            {snap.status === "idle" && <span className="text-amber"> · ready</span>}
            {snap.status === "running" && <span className="text-mint"> · running</span>}
            {snap.status === "done" && <span className="text-sky"> · done</span>}
          </>
        )}
      </p>
      <div className="flex items-center gap-3">
        <LogViewer />
        <PlayResetButtons className="hidden md:flex" />
      </div>
    </div>
  );
}

/** Bar bawah khusus mobile: aksi utama & reset di jangkauan jempol. */
export function DemoBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-wall bg-night/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
      <PlayResetButtons reveal />
    </div>
  );
}
