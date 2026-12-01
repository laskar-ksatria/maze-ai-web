import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const faceVariants = cva(
  "relative flex w-full items-center justify-center gap-2.5 transition-transform duration-100 ease-out group-hover/px:-translate-0.5 group-active/px:translate-1 group-disabled/px:translate-0 group-aria-disabled/px:translate-0 motion-reduce:transition-none",
  {
    variants: {
      tone: {
        amber: "bg-amber text-ink",
        dark: "border-2 border-wall bg-panel text-sand group-hover/px:border-amber group-hover/px:text-amber",
      },
      size: {
        md: "min-h-11 px-4 py-2.5 text-sm",
        lg: "min-h-13 px-6 py-3.5 text-base",
      },
    },
    defaultVariants: { tone: "amber", size: "md" },
  },
);

type FaceProps = VariantProps<typeof faceVariants> & { children: ReactNode; faceClassName?: string };

/** Tombol/link bergaya kartrid: blok bayangan tetap, wajahnya terangkat saat hover. */
export function PixelButton({
  tone = "amber",
  size = "md",
  href,
  children,
  className,
  faceClassName,
  ...props
}: FaceProps & Omit<ComponentProps<"button">, "children"> & { href?: string }) {
  const face = <span className={cn(faceVariants({ tone, size }), faceClassName)}>{children}</span>;
  const variant = tone === "amber" ? "pixel" : "pixel-dark";
  if (href) {
    return (
      <Button asChild variant={variant} size="px" className={className}>
        <a href={href}>{face}</a>
      </Button>
    );
  }
  return (
    <Button variant={variant} size="px" className={className} {...props}>
      {face}
    </Button>
  );
}
