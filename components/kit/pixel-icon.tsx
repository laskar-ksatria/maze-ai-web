import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** Ikon 16×16 dari ui.png, tampil 2× tanpa smoothing. */
const iconVariants = cva(
  "pixelated block size-8 shrink-0 bg-[url(/assets/ui.png)] bg-no-repeat [background-size:160px_80px]",
  {
    variants: {
      name: {
        play: "[background-position:0_0]",
        ff: "[background-position:-32px_0]",
        stop: "[background-position:-64px_0]",
        dice: "[background-position:-96px_0]",
        brain: "[background-position:-128px_0]",
      },
    },
  },
);

export type IconName = NonNullable<VariantProps<typeof iconVariants>["name"]>;

export function PixelIcon({ name, className }: { name: IconName; className?: string }) {
  return <span aria-hidden className={cn(iconVariants({ name }), className)} />;
}

/** Ekor gelembung pikiran (16×8 di ui.png, tampil 2×). */
export function BubbleTail({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pixelated block h-4 w-8 bg-[url(/assets/ui.png)] bg-no-repeat [background-position:-48px_-32px] [background-size:160px_80px]",
        className,
      )}
    />
  );
}
