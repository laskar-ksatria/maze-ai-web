"use client";

import { cn } from "@/lib/utils";
import { FarmAiViewer } from "@/components/farm/farm-grid";
import { FarmLogViewer } from "@/components/farm/farm-log";
import { useFarm } from "@/lib/hooks";
import type { Phase } from "@/lib/farm/api";
import type { FarmLink } from "@/lib/farm/store";

const PHASE: Record<Phase, { label: string; bar: string }> = {
  morning: { label: "morning", bar: "bg-straw" },
  day: { label: "day", bar: "bg-azure" },
  afternoon: { label: "afternoon", bar: "bg-ember" },
  night: { label: "night", bar: "bg-wall" },
};
// porsi tiap fase dari 4 menit sehari: pagi 45 dtk, siang 105, sore 60, malam 30
const SPANS: [Phase, string][] = [
  ["morning", "w-[18.75%]"],
  ["day", "w-[43.75%]"],
  ["afternoon", "w-1/4"],
  ["night", "flex-1"],
];

const LINK: Record<FarmLink, { label: string; dot: string }> = {
  off: { label: "connecting…", dot: "bg-muted" },
  connecting: { label: "connecting…", dot: "bg-straw motion-safe:animate-pulse-px" },
  live: { label: "live", dot: "bg-grass motion-safe:animate-pulse-px" },
  reconnecting: { label: "reconnecting…", dot: "bg-ember motion-safe:animate-pulse-px" },
  down: { label: "offline", dot: "bg-tomato" },
};

const Dot = ({ className }: { className: string }) => (
  <i aria-hidden className={cn("mr-1.5 inline-block size-2.5 border-2", className)} />
);

function FarmStatus() {
  const f = useFarm();
  const link = f.paused && f.link === "live" ? { label: "paused", dot: "bg-muted" } : LINK[f.link];
  return (
    <>
      <span className="whitespace-nowrap">
        <Dot className={link.dot} />
        <span className="text-foreground">{link.label}</span>
      </span>
      {f.ready && (
        <>
          {" "}
          · day <span className="text-foreground">{f.time.day}</span> ·{" "}
          <span className="text-foreground">{f.time.clock}</span> ·{" "}
          <span className="whitespace-nowrap">
            <Dot className={PHASE[f.time.phase].bar} />
            <span className="text-foreground">{PHASE[f.time.phase].label}</span>
          </span>
        </>
      )}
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
      <span aria-hidden className="font-pixel text-sm">
        Day
      </span>
      <div
        aria-hidden
        // clip: penanda digeser dengan translate selebar bar, tanpa ini halaman mobile bisa digeser ke samping
        className="relative flex h-4 min-w-0 flex-1 overflow-x-clip border-2 sm:max-w-80 min-[75rem]:w-72 min-[75rem]:flex-none"
      >
        {SPANS.map(([ph, w]) => (
          <i key={ph} className={cn("h-full", w, PHASE[ph].bar)} />
        ))}
        <span className="absolute inset-0" style={{ transform: `translateX(${f.dayPct}%)` }}>
          <i className="absolute -top-1.5 -bottom-1.5 -left-0.5 w-1 bg-foreground outline-2 outline-background" />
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
          <i className={cn("size-2.5 border-2", PHASE[ph].bar)} />
          {ph === "night" ? "night 30 s" : PHASE[ph].label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Kebunnya satu dan ditonton bersama, jadi tidak ada tombol yang mengubahnya: hanya jendela ke
 * dalam AI-nya. Di mobile tombol ini ada di bar bawah (DemoBar).
 */
export function FarmButtons({ className }: { className?: string }) {
  return (
    <div className={cn("flex gap-3", className)}>
      <FarmAiViewer className="mr-1 flex-1 md:flex-none" />
      <FarmLogViewer className="mr-1 flex-1 md:flex-none" />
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
      <p
        className="col-span-2 min-w-0 font-mono text-sm leading-relaxed text-muted-foreground tabular-nums md:col-span-1 min-[75rem]:hidden"
        aria-live="off"
      >
        <FarmStatus />
      </p>
      <FarmButtons className="hidden md:flex min-[75rem]:col-start-2 min-[75rem]:row-start-1" />
      <DayTrack className={cn("col-span-2 mt-2 min-[75rem]:row-start-1 min-[75rem]:mt-0", wide)} />
      <DayLegend className={cn("col-span-2 min-[75rem]:row-start-2 min-[75rem]:-mt-2", wide)} />
    </div>
  );
}
