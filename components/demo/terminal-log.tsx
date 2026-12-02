"use client";

import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CopyIcon, ArrowDownIcon, TrashIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useGameLog, useGameSnapshot } from "@/lib/hooks";
import { fmtTime, getGame, type LogKind, type LogLine, type Server, type Status } from "@/lib/maze/game";

type Filter = "all" | "move" | "event" | "sys";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "move", label: "Moves" },
  { value: "event", label: "Events" },
  { value: "sys", label: "System" },
];

const GROUP: Record<LogKind, Filter> = {
  move: "move",
  bump: "event",
  think: "event",
  guard: "event",
  map: "event",
  win: "event",
  sys: "sys",
  cmd: "sys",
  out: "sys",
  err: "sys",
};

const STYLE: Record<LogKind, { label: string; tag: string; msg: string }> = {
  move: { label: "MOVE", tag: "text-dusk", msg: "text-sand/75" },
  bump: { label: "BUMP", tag: "text-coral", msg: "text-sand" },
  think: { label: "THINK", tag: "text-amber", msg: "text-butter" },
  guard: { label: "GUARD", tag: "text-rust", msg: "text-sand" },
  map: { label: "MAP", tag: "text-sky", msg: "text-sand" },
  win: { label: "WIN", tag: "text-mint", msg: "text-lime" },
  sys: { label: "SYS", tag: "text-dusk", msg: "text-dusk" },
  cmd: { label: "$", tag: "text-amber", msg: "text-cream" },
  out: { label: ">", tag: "text-dusk", msg: "text-sand" },
  err: { label: "ERR", tag: "text-coral", msg: "text-coral" },
};

const BADGE: Record<Status, { label: string; text: string; dot: string }> = {
  empty: { label: "no maze", text: "text-dusk", dot: "bg-dusk" },
  loading: { label: "fetching", text: "text-amber", dot: "bg-amber motion-safe:animate-blink" },
  error: { label: "error", text: "text-coral", dot: "bg-coral" },
  generating: { label: "carving", text: "text-amber", dot: "bg-amber motion-safe:animate-blink" },
  idle: { label: "ready", text: "text-amber", dot: "bg-amber" },
  starting: { label: "starting", text: "text-amber", dot: "bg-amber motion-safe:animate-blink" },
  running: { label: "live", text: "text-mint", dot: "bg-mint motion-safe:animate-blink" },
  stopping: { label: "stopping", text: "text-amber", dot: "bg-amber motion-safe:animate-blink" },
  done: { label: "done", text: "text-sky", dot: "bg-sky" },
  expired: { label: "expired", text: "text-dusk", dot: "bg-dusk" },
};

/** Subjudul bilah terminal, dari GET /health. */
const SERVER_LABEL: Record<Server, string> = {
  unknown: "maze-ai@lab · connecting to the maze server",
  up: "maze-ai@lab · live model over SSE",
  mock: "maze-ai@lab · mock model (built-in teacher)",
  llm_down: "maze-ai@lab · model offline",
  unreachable: "maze-ai@lab · maze server unreachable",
};
const SEGMENTS = 20;

function lineText(l: LogLine) {
  return `[${fmtTime(l.t)}] ${STYLE[l.kind].label.padEnd(6, " ")} ${l.text}`;
}

/**
 * Jendela terminal yang mengisi tinggi wadahnya.
 * - "dialog" (popup desktop): log + statistik run.
 * - "drawer" (mobile): log saja, aman dari gestur tarik drawer.
 * `action` dipasang di ujung kanan bilah judul (mis. tombol tutup).
 */
export function TerminalLog({ variant, action }: { variant: "dialog" | "drawer"; action?: ReactNode }) {
  const inDrawer = variant === "drawer";
  const lines = useGameLog();
  const snap = useGameSnapshot();
  const [filter, setFilter] = useState<Filter>("all");
  const [follow, setFollow] = useState(true);
  const [mark, setMark] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  const visible = useMemo(
    () => (filter === "all" ? lines : lines.filter((l) => GROUP[l.kind] === filter)),
    [lines, filter],
  );
  const unseen = follow ? 0 : visible.filter((l) => l.id > mark).length;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && follow) el.scrollTop = el.scrollHeight;
  }, [visible, follow]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
    if (atBottom === follow) return;
    setFollow(atBottom);
    if (!atBottom) setMark(visible.at(-1)?.id ?? 0);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(visible.map(lineText).join("\n"));
      toast.success(`Copied ${visible.length} log lines`);
    } catch {
      toast.error("Couldn't copy. The browser blocked clipboard access.");
    }
  };

  const share = snap.totalPath ? snap.knownPath / snap.totalPath : 0;
  const pct = Math.round(share * 100);
  const filled = Math.round(share * SEGMENTS);

  return (
    <div className="flex min-h-0 flex-1 flex-col border-2 border-wall bg-ink">
      {/* bilah judul */}
      <div className="flex items-center gap-3 border-b-2 border-wall bg-panel px-3 py-2.5">
        <span aria-hidden className="flex gap-1.5">
          <i className="size-3 bg-coral" />
          <i className="size-3 bg-amber" />
          <i className="size-3 bg-mint" />
        </span>
        <span className="font-pixel text-sm text-sand">run.log</span>
        <span className="hidden truncate text-sm text-muted-foreground sm:inline">
          {SERVER_LABEL[snap.server]}
        </span>
        <span
          className={cn("ml-auto flex shrink-0 items-center gap-2 font-pixel text-xs", BADGE[snap.status].text)}
        >
          <i aria-hidden className={cn("size-2", BADGE[snap.status].dot)} />
          {BADGE[snap.status].label}
        </span>
        {action}
      </div>

      {/* toolbar */}
      {/* tombol tampil 32px; ::after memperluas area sentuh ke 44px */}
      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-2 border-b border-panel px-1.5 py-1.5 sm:px-3">
        <ToggleGroup
          type="single"
          value={filter}
          onValueChange={(v) => v && setFilter(v as Filter)}
          aria-label="Filter log"
          spacing={1}
          className="flex-wrap"
        >
          {FILTERS.map((f) => (
            <ToggleGroupItem
              key={f.value}
              value={f.value}
              className="relative after:absolute after:inset-x-0 after:-inset-y-1.5 h-8 px-2 text-xs sm:px-2.5 text-muted-foreground hover:text-sand data-[state=on]:bg-amber data-[state=on]:text-ink active:scale-95"
            >
              {f.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex gap-1">
          <Button
            variant="ghost"
            onClick={copy}
            disabled={!visible.length}
            className="relative after:absolute after:inset-x-0 after:-inset-y-1.5 h-8 px-2 text-xs sm:px-2.5 text-muted-foreground hover:text-sand active:scale-95"
          >
            <CopyIcon aria-hidden />
            <span className="sr-only sm:not-sr-only">Copy</span>
          </Button>
          <Button
            variant="ghost"
            onClick={() => getGame().clearLog()}
            className="relative after:absolute after:inset-x-0 after:-inset-y-1.5 h-8 px-2 text-xs sm:px-2.5 text-muted-foreground hover:text-coral active:scale-95"
          >
            <TrashIcon aria-hidden />
            <span className="sr-only sm:not-sr-only">Clear</span>
          </Button>
        </div>
      </div>

      <div
        className={
          inDrawer
            ? "flex min-h-0 flex-1 flex-col"
            : "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto]"
        }
      >
        {/* log */}
        <div className={cn("relative min-h-0 min-w-0", inDrawer && "flex-1")}>
          <div
            ref={scroller}
            onScroll={onScroll}
            role="log"
            aria-live="off"
            aria-label="Simulation log"
            tabIndex={0}
            data-vaul-no-drag={inDrawer || undefined}
            className={cn(
              "bg-scanlines h-full overflow-y-auto overscroll-contain px-3 py-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber",
            )}
          >
            {visible.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                {filter === "all"
                  ? "The log is empty."
                  : "No lines for this filter yet."}
              </p>
            ) : (
              visible.map((l) => {
                const s = STYLE[l.kind];
                return (
                  <div
                    key={l.id}
                    className="grid grid-cols-[6ch_minmax(0,1fr)] gap-x-2 motion-safe:animate-log-in sm:grid-cols-[7ch_6ch_minmax(0,1fr)] sm:gap-x-3"
                  >
                    <span className="hidden text-dusk/80 tabular-nums sm:block">{fmtTime(l.t)}</span>
                    <span className={s.tag}>{s.label}</span>
                    <span className={cn("break-words whitespace-pre-wrap", s.msg)}>{l.text}</span>
                  </div>
                );
              })
            )}
          </div>
          {unseen > 0 && (
            <Button
              size="sm"
              onClick={() => setFollow(true)}
              className="absolute right-3 bottom-3 min-h-11 px-3 font-mono text-sm shadow-px active:scale-95"
            >
              <ArrowDownIcon aria-hidden />
              {unseen} new {unseen === 1 ? "line" : "lines"}
            </Button>
          )}
        </div>

        {/* statistik: satu baris di bawah log supaya popup tetap ringkas. Tidak ada di drawer mobile. */}
        {!inDrawer && (
          <aside
            aria-label="Run stats"
            className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-8 border-t border-panel px-4 py-3 text-sm"
          >
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <Stat label="steps" value={snap.steps} />
              <Stat label="wall hits" value={snap.wallHits} tone={snap.wallHits ? "text-coral" : "text-sand"} />
              <Stat label="model calls" value={snap.calls} />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-muted-foreground">
                <span>map known</span>
                <span className="text-sky tabular-nums">{pct}%</span>
              </div>
              <div
                role="meter"
                aria-label="Share of the map known"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="grid grid-cols-20 gap-0.5 border-2 border-wall bg-night p-0.5"
              >
                {Array.from({ length: SEGMENTS }, (_, i) => (
                  <i key={i} className={cn("h-3", i < filled ? "bg-sky" : "bg-panel")} />
                ))}
              </div>
              <div className="text-muted-foreground tabular-nums">
                {snap.totalPath ? `${snap.knownPath}/${snap.totalPath} path cells` : "no map yet"}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "text-sand" }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="flex flex-col">
      <span className="whitespace-nowrap text-muted-foreground">{label}</span>
      <span className={cn("font-pixel text-2xl leading-tight tabular-nums", tone)}>{value}</span>
    </div>
  );
}
