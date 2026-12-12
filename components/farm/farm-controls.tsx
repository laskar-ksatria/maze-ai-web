"use client";

import { PauseIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { PixelButton } from "@/components/ui/pixel-button";
import { PixelIcon } from "@/components/kit/pixel-icon";
import { FarmMapViewer } from "@/components/farm/farm-grid";
import { useFarm } from "@/lib/hooks";
import { getFarm, type Phase } from "@/lib/farm/sim";

const PHASE: Record<Phase, { label: string; tone: string; bar: string }> = {
  morning: { label: "morning", tone: "text-butter", bar: "bg-butter/80" },
  day: { label: "day", tone: "text-sky", bar: "bg-sky/70" },
  evening: { label: "evening", tone: "text-amber", bar: "bg-rust/80" },
  night: { label: "night", tone: "text-dusk", bar: "bg-panel-2" },
};
// porsi tiap fase dari 4 menit sehari: pagi 45 dtk, siang 105, sore 60, malam 30
const SPANS: [Phase, string][] = [
  ["morning", "w-[18.75%]"],
  ["day", "w-[43.75%]"],
  ["evening", "w-1/4"],
  ["night", "flex-1"],
];

function FarmStatus() {
  const f = useFarm();
  const p = PHASE[f.phase];
  return (
    <>
      day <span className="text-sand">{f.day}</span> · <span className="text-sand">{f.time}</span> ·{" "}
      <span className={p.tone}>{p.label}</span>
      {f.paused ? <span className="text-amber"> · paused</span> : f.fast ? <span className="text-mint"> · 4× speed</span> : null}
    </>
  );
}

/**
 * Bar sehari: empat fase berwarna dan penanda waktu sekarang (bergeser dengan transform).
 * Mulai 1200px status hari/jam ikut di baris bar, sejajar dengan tombol di kanan.
 */
function DayTrack({ className }: { className?: string }) {
  const f = useFarm();
  return (
    <div className={cn("flex min-w-0 items-center gap-3 min-[75rem]:gap-5", className)}>
      <span aria-hidden className="font-pixel text-sm text-sand">
        Day
      </span>
      <div
        aria-hidden
        className="relative flex h-4 min-w-0 flex-1 border-2 border-wall bg-ink sm:max-w-80 min-[75rem]:w-72 min-[75rem]:flex-none"
      >
        {SPANS.map(([ph, w]) => (
          <i key={ph} className={cn("h-full", w, PHASE[ph].bar)} />
        ))}
        <span className="absolute inset-0" style={{ transform: `translateX(${f.dayPct}%)` }}>
          <i className="absolute -top-1.5 -bottom-1.5 -left-0.5 w-1 bg-sand outline-1 outline-ink" />
        </span>
      </div>
      <p className="hidden min-w-0 font-mono text-sm text-muted-foreground tabular-nums min-[75rem]:block" aria-live="off">
        <FarmStatus />
      </p>
    </div>
  );
}

function DayLegend({ className }: { className?: string }) {
  return (
    <ul aria-hidden className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {SPANS.map(([ph]) => (
        <li key={ph} className="flex items-center gap-1.5">
          <i className={cn("size-2", PHASE[ph].bar)} />
          {ph === "night" ? "night 30 s" : PHASE[ph].label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Jeda/lanjut, 4×, dan kebun baru. Di mobile tombol ini ada di bar bawah (DemoBar).
 * Di bawah 1200px dibuat ringkas (Pause hanya ikon, 4× tanpa ikon) supaya status tetap muat.
 */
export function FarmButtons({ className }: { className?: string }) {
  const f = useFarm();
  const farm = getFarm();
  return (
    <div className={cn("flex gap-3", className)}>
      <PixelButton
        tone="dark"
        onClick={() => farm.setPaused(!f.paused)}
        aria-label={f.paused ? "Resume the farm" : "Pause the farm"}
        className="mr-1"
        faceClassName="min-h-14 px-3.5 md:px-4"
      >
        {f.paused ? <PixelIcon name="play" /> : <PauseIcon aria-hidden weight="fill" className="size-5 text-amber" />}
        <span className="hidden min-[75rem]:inline">{f.paused ? "Play" : "Pause"}</span>
      </PixelButton>
      <PixelButton
        tone={f.fast ? "amber" : "dark"}
        onClick={() => farm.setFast(!f.fast)}
        aria-pressed={f.fast}
        aria-label="Run the farm at 4× speed"
        className="mr-1"
        faceClassName={cn("px-3.5 md:px-4", f.fast ? "min-h-14 border-2 border-amber" : "min-h-14")}
      >
        <PixelIcon name="ff" className="hidden min-[75rem]:block" />
        4×
      </PixelButton>
      <PixelButton
        onClick={() => farm.reroll()}
        aria-label="New farm: start over with a fresh random farm"
        className="mr-1 flex-1 sm:flex-none"
        faceClassName="min-h-14 md:min-w-44"
      >
        <PixelIcon name="dice" />
        New farm
      </PixelButton>
    </div>
  );
}

/**
 * Panel di atas peta kebun.
 * Mulai 1200px: baris 1 = bar sehari + status di kiri, tepat sejajar (tengah) dengan tombol di kanan;
 * legenda di baris 2. Di bawahnya: status + tombol, lalu bar sehari selebar layar, lalu legenda.
 * id="farm-demo": awal "satu layar" (panel ini + peta), dipakai FarmWorld untuk mengukur ruang.
 */
export function FarmControls() {
  const wide = "min-[75rem]:col-span-1 min-[75rem]:col-start-1";
  return (
    <div id="farm-demo" className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 min-[75rem]:gap-x-10">
      <p className="min-w-0 font-mono text-sm text-muted-foreground tabular-nums min-[75rem]:hidden" aria-live="off">
        <FarmStatus />
      </p>
      <div className="flex items-center gap-3 min-[75rem]:col-start-2 min-[75rem]:row-start-1">
        <FarmMapViewer />
        <FarmButtons className="hidden md:flex" />
      </div>
      <DayTrack className={cn("col-span-2 mt-2 min-[75rem]:row-start-1 min-[75rem]:mt-0", wide)} />
      <DayLegend className={cn("col-span-2 min-[75rem]:row-start-2 min-[75rem]:-mt-2", wide)} />
    </div>
  );
}
