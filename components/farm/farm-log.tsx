"use client";

import { useLayoutEffect, useRef } from "react";
import { TerminalWindowIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/kit/panel";
import { useFarm } from "@/lib/hooks";
import type { Decision } from "@/lib/farm/api";
import { toolCall, type LogEntry } from "@/lib/farm/store";

/** Siapa yang memutuskan, dengan jujur: model, atau aturan cadangan beserta alasannya. */
export function sourceText({ source, route_corrected, latency_ms }: Decision) {
  const ms = latency_ms === null ? "" : ` · ${latency_ms} ms`;
  switch (source) {
    case "model":
      return `model${ms}${route_corrected ? " · route fixed by the server" : ""}`;
    case "teacher_timeout":
      return "backup rule · the model didn't answer in time";
    case "teacher_invalid":
      return "backup rule · the model's answer didn't work";
    case "mock":
      return "practice rule · no model connected";
  }
}

function Entry({ entry }: { entry: LogEntry }) {
  if (entry.kind === "day") {
    const { s } = entry;
    const avg = s.latency_ms.avg;
    return (
      <li className="border-y border-clay py-2 text-straw">
        day {s.day} done · {s.decisions} decisions, {s.by_source.model} by the model
        {avg !== null && ` · ${Math.round(avg)} ms on average`}
      </li>
    );
  }
  const { d } = entry;
  const ok = d.source === "model" && !d.route_corrected;
  return (
    <li className="grid gap-x-4 gap-y-0.5 motion-safe:animate-log-in sm:grid-cols-[7ch_minmax(0,1fr)]">
      <span className="text-dusk tabular-nums">{entry.clock}</span>
      <div className="min-w-0">
        <p className="text-pretty text-milk">{d.thought || "(no thought)"}</p>
        <p className="break-words text-lime">{toolCall(d)}</p>
        <p className={cn("text-xs", ok ? "text-dusk" : "text-ember")}>
          #{d.call} · {sourceText(d)}
        </p>
      </div>
    </li>
  );
}

function FarmLog() {
  const { log, ready } = useFarm();
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  // ikuti baris terbaru, kecuali pengunjung sedang membaca yang lama
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [log]);

  return (
    <div
      ref={scroller}
      onScroll={(e) => {
        const el = e.currentTarget;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
      }}
      role="log"
      aria-live="off"
      aria-label="Farm decisions"
      tabIndex={0}
      data-vaul-no-drag
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-3 bg-bark p-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:outline-ring sm:p-4 md:h-[28rem] md:flex-none"
    >
      {log.length ? (
        <ol className="flex flex-col gap-3">
          {log.map((l) => (
            <Entry key={l.id} entry={l} />
          ))}
        </ol>
      ) : (
        <p className="py-8 text-center text-dusk">
          {ready ? "No decisions yet. The robot decides every few seconds while it's awake." : "Waiting for the farm…"}
        </p>
      )}
    </div>
  );
}

export function FarmLogViewer({ className }: { className?: string }) {
  return (
    <Panel
      theme="farm"
      panel="farm_logs"
      title="Farm log"
      description="Every decision since you started watching: the thought, the tool call, and who made it."
      className={className}
      button={
        <>
          <TerminalWindowIcon aria-hidden className="size-5" />
          Logs
        </>
      }
    >
      <FarmLog />
    </Panel>
  );
}
