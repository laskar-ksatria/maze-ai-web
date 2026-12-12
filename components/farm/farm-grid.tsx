"use client";

import { Fragment, useState } from "react";
import { GridFourIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PixelButton } from "@/components/ui/pixel-button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { useFarm, useIsDesktop } from "@/lib/hooks";
import { BAG, COLS, FEED, ROBOT_CODE, ROWS, TANK } from "@/lib/farm/sim";

const TITLE = "Map in the AI's head";
const DESCRIPTION = "The whole farm as an array of numbers, read live from the demo. This is what the model sees.";

/** Warna angka: kuning = butuh perhatian, hijau muda = tanaman basah sedang tumbuh. */
function tone(v: number) {
  if (v === 0) return "text-teal";
  if (v === 12) return "text-mint/70";
  if (v === 1 || v === 13 || v === 14 || v === 15 || v === 16) return "text-dusk/80";
  if (v === 2) return "text-sand/80";
  if (v === 3) return "text-sky";
  if (v >= 4 && v <= 6) return "text-rust";
  if (v === 7 || v === 10) return "text-amber";
  if (v === 8 || v === 11) return "text-dusk";
  if (v >= 20 && v < 50) {
    const o = v % 10;
    return o >= 6 || o % 2 === 0 ? "text-amber" : "text-lime";
  }
  if (v >= 50) return v % 2 ? "text-amber" : "text-cream";
  return "text-dusk";
}

const KEY: [string, string][] = [
  ["0", "grass"],
  ["1", "path"],
  ["2", "fence"],
  ["3", "water"],
  ["4", "well"],
  ["5 · 6", "barn · door"],
  ["7 · 8", "trough empty · full"],
  ["9", "robot"],
  ["10 · 11", "soil dry · wet"],
  ["12", "tree"],
  ["13 · 14", "house · door"],
  ["15 · 16", "lamp · decor"],
  ["20–27", "corn"],
  ["30–37", "wheat"],
  ["50 · 51", "chicken fed · hungry"],
  ["60 · 61", "cow fed · hungry"],
  ["70 · 71", "fish fed · hungry"],
];

const Punct = ({ children }: { children: string }) => <span className="text-muted-foreground">{children}</span>;
const Field = ({ k, v, last }: { k: string; v: string | number; last?: boolean }) => (
  <>
    <span className="text-dusk">{k}</span>
    <Punct>: </Punct>
    <span className={typeof v === "number" ? "text-sand" : "text-lime"}>{typeof v === "number" ? v : `"${v}"`}</span>
    {!last && <Punct>, </Punct>}
  </>
);

/** Peta di kepala AI: grid sebagai array JavaScript + status robot, diperbarui langsung. */
function FarmArray() {
  const f = useFarm();
  const [rx, ry] = f.robot;
  const target = f.target;
  const rows = f.grid.length ? f.grid : Array.from({ length: ROWS }, () => Array<number | null>(COLS).fill(null));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-2">
      <div className="shrink-0 overflow-x-auto border-2 border-wall bg-ink p-3 sm:p-4">
        <p className="sr-only">
          A {COLS} by {ROWS} array of numbers, one per cell. The legend below explains the codes. The robot is at column{" "}
          {rx}, row {ry}.
        </p>
        <pre aria-hidden className="w-max font-mono text-xs leading-relaxed lg:text-sm">
          <span className="text-sand">robot</span>
          <Punct>{" = { "}</Punct>
          <Field k="x" v={rx} />
          <Field k="y" v={ry} />
          <Field k="facing" v={f.dir} />
          <Field k="under" v={f.under} />
          <Field k="water" v={f.water} />
          <Field k="feed" v={f.feed} />
          <Field k="basket" v={f.basket} last />
          {f.inside && (
            <>
              <Punct>, </Punct>
              <Field k="inside" v="house" last />
            </>
          )}
          <Punct>{" }"}</Punct>
          {"\n\n"}
          <span className="text-sand">grid</span>
          <Punct> = [</Punct>
          {"\n"}
          {rows.map((row, y) => (
            <Fragment key={y}>
              {"  "}
              <Punct>[</Punct>
              {row.map((v, x) => {
                const robot = v === ROBOT_CODE && x === rx && y === ry;
                const aim = !robot && target?.[0] === x && target?.[1] === y;
                return (
                  <Fragment key={x}>
                    <span
                      className={cn(
                        v === null ? "text-wall" : robot ? "bg-cream text-ink" : aim ? "bg-coral text-ink" : tone(v),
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
          <i className="size-3 bg-amber" />
          needs attention
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 bg-coral" />
          AI target
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 bg-cream" />
          robot (9)
        </li>
        <li className="flex items-center gap-2">
          <i className="size-3 bg-lime" />
          wet crop, growing
        </li>
      </ul>

      <dl className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-4 gap-y-1.5 border-t border-wall pt-4 text-xs">
        {KEY.map(([code, name]) => (
          <div key={code} className="flex gap-2">
            <dt className="w-14 shrink-0 text-sand tabular-nums">{code}</dt>
            <dd className="text-muted-foreground">{name}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs leading-relaxed text-pretty text-muted-foreground">
        Read as grid[y][x]. Crops: tens = crop, ones = stage × 2 + wet (stage 3 is ready to harvest). Water {TANK},
        feed {FEED}, basket {BAG} at most. One action per step:{" "}
        <span className="text-sand">up · down · left · right · water · sow · harvest · feed · refill · deposit</span>,
        always on the cell the robot faces.
      </p>
    </div>
  );
}

/**
 * Tombol "AI map": peta di kepala AI sebagai array angka. Desktop membuka dialog,
 * mobile drawer dari bawah (seperti tombol Logs di maze).
 */
export function FarmMapViewer() {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);

  const trigger = (
    <PixelButton
      tone="dark"
      className="mr-1"
      faceClassName="min-h-11 gap-2 px-3 py-2 text-xs md:min-h-14 md:gap-2.5 md:px-3.5 md:text-sm"
    >
      <GridFourIcon aria-hidden className="size-4 text-lime md:size-5" />
      AI map
    </PixelButton>
  );

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-6rem)] flex-col gap-4 border-2 border-wall bg-night p-5 shadow-px-lg shadow-black/60 ring-0 sm:max-w-5xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <DialogTitle className="font-pixel text-base text-lime">{TITLE}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">{DESCRIPTION}</DialogDescription>
            </div>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close the AI map"
                className="-mt-1.5 -mr-1.5 size-9 text-muted-foreground hover:text-sand focus-visible:outline-2 focus-visible:outline-amber active:scale-95"
              >
                <XIcon aria-hidden className="size-4" />
              </Button>
            </DialogClose>
          </div>
          <FarmArray />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    // sama dengan LogViewer: matikan trik body vaul supaya halaman tidak melompat saat ditutup
    <Drawer open={open} onOpenChange={setOpen} noBodyStyles repositionInputs={false}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="h-[90dvh] border-t-2 border-wall bg-night pb-[max(1rem,env(safe-area-inset-bottom))] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[90dvh]">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-4 pt-2 pb-2 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="font-pixel text-base text-lime">{TITLE}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">{DESCRIPTION}</DrawerDescription>
          </div>
          <DrawerClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close the AI map" className="-mr-2 size-11 shrink-0">
              <XIcon aria-hidden className="size-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4">
          <FarmArray />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
