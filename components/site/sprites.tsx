"use client";

import { PixelCanvas } from "@/components/kit/pixel-canvas";
import { spr } from "@/lib/kit/kit";

export function NavLogo() {
  return (
    <PixelCanvas
      width={32}
      height={32}
      label=""
      aria-hidden
      draw={(c, kit, clock) => {
        c.clearRect(0, 0, 32, 32);
        spr(kit, c, "idle", clock, 0, 0, 2);
      }}
      className="size-8"
      compact
    />
  );
}
