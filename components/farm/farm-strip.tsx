"use client";

import { FarmCanvas } from "@/components/farm/farm-canvas";
import { useReducedMotion } from "@/lib/hooks";
import { STRIP_H, STRIP_W, drawStrip } from "@/lib/farm/draw";

/** Strip banner: robot berjalan menyusuri lima petak gandum dan menyiram satu per satu. */
export function FarmStrip({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <FarmCanvas
      width={STRIP_W}
      height={STRIP_H}
      label="The robot farmer walks along a row of wheat, watering each plot"
      draw={drawStrip}
      live={!reduce}
      // reduced motion: satu frame diam saat robot menyiram petak ketiga
      still={3000}
      className={className}
    />
  );
}
