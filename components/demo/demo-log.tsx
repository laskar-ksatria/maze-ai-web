"use client";

import { useState } from "react";
import { TerminalWindowIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PixelButton } from "@/components/ui/pixel-button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { TerminalLog } from "@/components/demo/terminal-log";
import { track } from "@/lib/analytics";
import { useGameStatus, useIsDesktop } from "@/lib/hooks";
import type { Status } from "@/lib/maze/game";

const DOT: Record<Status, string> = {
  empty: "bg-dusk",
  loading: "bg-amber motion-safe:animate-blink",
  error: "bg-coral",
  generating: "bg-amber motion-safe:animate-blink",
  idle: "bg-amber",
  starting: "bg-amber motion-safe:animate-blink",
  running: "bg-mint motion-safe:animate-blink",
  stopping: "bg-amber motion-safe:animate-blink",
  done: "bg-sky",
  expired: "bg-dusk",
};

const TITLE = "Terminal log";
const DESCRIPTION = "Every thought, step, and wall hit from the AI driving the robot.";

/**
 * Tombol "Logs". Desktop: terminal muncul sebagai popup (Dialog) dengan efek layar CRT.
 * Mobile: drawer dari bawah. State `open` dipakai bersama supaya panel tetap terbuka
 * walau lebar layar melewati breakpoint.
 */
export function LogViewer() {
  const desktop = useIsDesktop();
  const status = useGameStatus();
  const [open, setOpen] = useState(false);
  const toggle = (next: boolean) => {
    if (next) track("panel_open", { panel: "maze_logs" });
    setOpen(next);
  };

  // mobile: ringkas, 44px (target sentuh minimum), karena berdiri sendiri di baris status.
  // md+: min-h-14 = tinggi wajah Reset/Play di sebelahnya (ikon pixel 32px + padding)
  const trigger = (
    <PixelButton
      tone="secondary"
      className="mr-1"
      faceClassName="min-h-11 gap-2 px-3 py-2 text-xs md:min-h-14 md:gap-2.5 md:px-3.5 md:text-sm"
    >
      <TerminalWindowIcon aria-hidden className="size-4 text-amber md:size-5" />
      Logs
      <i aria-hidden className={cn("size-2", DOT[status])} />
    </PixelButton>
  );

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={toggle}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          showCloseButton={false}
          // fokus ke area log (bukan tombol filter pertama) supaya panah/PageDown langsung menggulir log
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.target as HTMLElement).querySelector<HTMLElement>('[role="log"]')?.focus();
          }}
          className="flex h-[min(36rem,calc(100dvh-6rem))] flex-col gap-0 bg-transparent p-0 shadow-px-lg shadow-black/60 ring-0 sm:max-w-3xl"
        >
          <DialogTitle className="sr-only">{TITLE}</DialogTitle>
          <DialogDescription className="sr-only">{DESCRIPTION}</DialogDescription>
          <TerminalLog
            variant="dialog"
            action={
              <DialogClose asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close log"
                  className="-my-1.5 -mr-1.5 size-9 text-muted-foreground hover:text-sand focus-visible:outline-2 focus-visible:outline-amber active:scale-95"
                >
                  <XIcon aria-hidden className="size-4" />
                </Button>
              </DialogClose>
            }
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    // noBodyStyles + repositionInputs={false}: matikan trik Safari/iOS vaul (body position:fixed
    // lalu window.scrollTo saat tutup). Dengan scroll-behavior: smooth, pemulihan scroll itu
    // ikut teranimasi sehingga halaman terlihat naik-turun saat drawer ditutup. Kunci scroll
    // tetap ditangani Radix Dialog di bawah vaul.
    <Drawer open={open} onOpenChange={toggle} noBodyStyles repositionInputs={false}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="h-[94dvh] border-t-2 border-wall bg-night pb-[max(1rem,env(safe-area-inset-bottom))] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[94dvh]">
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-4 pt-2 pb-2 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="font-pixel text-base text-amber">{TITLE}</DrawerTitle>
            <DrawerDescription className="sr-only">{DESCRIPTION}</DrawerDescription>
          </div>
          <DrawerClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close log" className="-mr-2 size-11 shrink-0">
              <XIcon aria-hidden className="size-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4">
          <TerminalLog variant="drawer" />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
