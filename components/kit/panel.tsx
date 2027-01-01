"use client";

import { useState, type ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react";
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
import { track, type AnalyticsEvent } from "@/lib/analytics";
import { useIsDesktop } from "@/lib/hooks";
import { cn } from "@/lib/utils";

/** Tema isi popup. Popup dirender di luar section-nya, jadi temanya dipasang lagi di sini. */
const THEME = { farm: "day", mail: "day mail mail-scale" };

type Props = {
  theme: keyof typeof THEME;
  panel: AnalyticsEvent["panel_open"]["panel"];
  title: string;
  description: string;
  /** isi tombol pembuka */
  button: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Tombol + popup bertema section-nya. Desktop membuka dialog, mobile drawer dari bawah. */
export function Panel({ theme, panel, title, description, button, className, children }: Props) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const toggle = (next: boolean) => {
    if (next) track("panel_open", { panel });
    setOpen(next);
  };

  const trigger = (
    <PixelButton tone="secondary" className={className} faceClassName="min-h-14 px-3.5">
      {button}
    </PixelButton>
  );

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={toggle}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent
          showCloseButton={false}
          className={cn(
            "flex max-h-[calc(100dvh-6rem)] flex-col gap-4 border-3 bg-background p-5 shadow-px-lg shadow-bark/70 ring-0 sm:max-w-5xl",
            THEME[theme],
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <DialogTitle className="font-pixel text-base">{title}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">{description}</DialogDescription>
            </div>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Close ${title}`}
                className="-mt-1.5 -mr-1.5 size-9 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:scale-95"
              >
                <XIcon aria-hidden className="size-4" />
              </Button>
            </DialogClose>
          </div>
          {children}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    // sama dengan LogViewer: matikan trik body vaul supaya halaman tidak melompat saat ditutup
    <Drawer open={open} onOpenChange={toggle} noBodyStyles repositionInputs={false}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent
        className={cn(
          "h-[90dvh] border-t-3 bg-background pb-[max(1rem,env(safe-area-inset-bottom))] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[90dvh]",
          THEME[theme],
        )}
      >
        <DrawerHeader className="flex-row items-center justify-between gap-3 px-4 pt-2 pb-2 text-left group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="font-pixel text-base">{title}</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">{description}</DrawerDescription>
          </div>
          <DrawerClose asChild>
            <Button variant="ghost" size="icon" aria-label={`Close ${title}`} className="-mr-2 size-11 shrink-0">
              <XIcon aria-hidden className="size-5" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
