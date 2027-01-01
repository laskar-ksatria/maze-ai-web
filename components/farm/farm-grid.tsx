"use client";

import { Fragment } from "react";
import { BrainIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Panel } from "@/components/kit/panel";
import { sourceText } from "@/components/farm/farm-log";
import { useFarm } from "@/lib/hooks";
import { COLS, ROWS } from "@/lib/farm/layout";
import { ROBOT_CODE, modelPrompt, toolCall } from "@/lib/farm/store";

/** Warna angka di atas cokelat tua: kuning = butuh perhatian, hijau muda = tanaman basah sedang tumbuh. */
function tone(v: number) {
  if (v === 0) return "text-grass";
  if (v === 12) return "text-grass";
  if (v === 3) return "text-azure";
  if (v >= 4 && v <= 6) return "text-ember";
  if (v === 7 || v === 10) return "text-straw";
  if (v >= 20 && v < 50) {
    const o = v % 10;
    return o >= 6 || o % 2 === 0 ? "text-straw" : "text-lime";
  }
  return "text-dusk";
}

const KEY: [string, string][] = [
  ["0", "grass"],
  ["1", "path"],
  ["2", "fence"],
  ["3", "water"],
  ["4", "well"],
  ["5 · 6", "barn · door"],
  ["7 · 8", "feeding spot empty · full"],
  ["9", "robot"],
  ["10 · 11", "soil dry · wet"],
  ["12", "tree"],
  ["13 · 14", "house · door"],
  ["15 · 16", "lamp · decor"],
  ["20–27", "corn"],
  ["30–37", "wheat"],
];

const Punct = ({ children }: { children: string }) => <span className="text-dusk">{children}</span>;

const BOX = "shrink-0 overflow-x-auto border-3 bg-bark p-3 font-mono text-xs leading-relaxed sm:p-4 lg:text-sm";

/** Yang dibaca model (teks) dan jawaban terakhirnya. */
function ModelExchange() {
  const f = useFarm();
  const d = f.decision;
  return (
    <div className="grid shrink-0 gap-4 lg:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-2">
        <h3 className="font-pixel text-sm">The model reads</h3>
        {/* tinggi prompt terpanjang (malam + 5 kebutuhan), supaya kotak tidak naik-turun */}
        <pre className={cn(BOX, "min-h-[calc(10lh+1.5rem)] flex-1 break-words whitespace-pre-wrap text-milk lg:min-h-[calc(9lh+2rem)]")}>
          {f.ready ? modelPrompt(f) : "Waiting for the farm…"}
        </pre>
      </section>
      <section className="flex min-w-0 flex-col gap-2">
        <h3 className="font-pixel text-sm">Its last answer</h3>
        <div className={cn(BOX, "flex-1 break-words")}>
          {d ? (
            <>
              <p className="text-milk">{d.thought}</p>
              <p className="mt-2 text-lime">{toolCall(d)}</p>
              <p className="mt-2 text-dusk">{sourceText(d)}</p>
            </>
          ) : (
            <p className="text-dusk">No decision yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

/** Kebun yang sama sebagai array angka, dari data backend. */
function FarmArray() {
  const f = useFarm();
  const { x: rx, y: ry } = f.robot;
  const rows = f.grid.length ? f.grid : Array.from({ length: ROWS }, () => Array<number | null>(COLS).fill(null));

  return (
    <section className="flex shrink-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-pixel text-sm">The farm in numbers</h3>
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
          The server&apos;s own map, one number per cell. The model never sees it: it learned the layout during
          training, so the short text below is enough to plan a route.
        </p>
      </div>
      <div className={BOX}>
        <p className="sr-only">
          A {COLS} by {ROWS} array of numbers, one per cell. The legend below explains the codes. The robot is at column{" "}
          {rx}, row {ry}.
        </p>
        <pre aria-hidden className="w-max text-tan">
          <span className="text-sand">grid</span>
          <Punct> = [</Punct>
          {"\n"}
          {rows.map((row, y) => (
            <Fragment key={y}>
              {"  "}
              <Punct>[</Punct>
              {row.map((v, x) => {
                const robot = v === ROBOT_CODE && x === rx && y === ry;
                const aim = !robot && f.target?.[0] === x && f.target?.[1] === y;
                return (
                  <Fragment key={x}>
                    <span
                      className={cn(
                        v === null ? "text-clay" : robot ? "bg-milk text-bark" : aim ? "bg-tomato text-milk" : tone(v),
                      )}
                    >
                      {v === null ? " ·" : String(v).padStart(2, " ")}
                    </span>
                    {x < row.length - 1 && <Punct>, </Punct>}
                  </Fragment>
                );
              })}
              <Punct>{y < rows.length - 1 ? "]," : "]"}</Punct>
              {"\n"}
            </Fragment>
          ))}
          <Punct>]</Punct>
        </pre>
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <li className="flex items-center gap-2">
          <i className="size-3 border-2 bg-straw" />
          needs attention
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 border-2 bg-tomato" />
          AI target
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 border-2 bg-milk" />
          robot (9)
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 border-2 bg-lime" />
          wet crop, growing
        </li>
      </ul>

      <dl className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-4 gap-y-1.5 border-t border-tan pt-4 text-xs">
        {KEY.map(([code, name]) => (
          <div key={code} className="flex gap-2">
            <dt className="w-14 shrink-0 font-medium tabular-nums">{code}</dt>
            <dd className="text-muted-foreground">{name}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-pretty text-muted-foreground">
        Read as grid[y][x]. Crops: tens = crop, ones = stage × 2 + wet (stage 3 is ready to harvest).
      </p>
    </section>
  );
}

export function FarmAiViewer({ className }: { className?: string }) {
  return (
    <Panel
      theme="farm"
      panel="farm_ai_view"
      title="Inside the farm AI"
      description="The farm right now, the text the model reads before every job, and its last answer."
      className={className}
      button={
        <>
          <BrainIcon aria-hidden className="size-5" />
          AI view
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain pb-2">
        <FarmArray />
        <ModelExchange />
      </div>
    </Panel>
  );
}
