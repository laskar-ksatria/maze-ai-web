import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";

// Warnanya token semantik, jadi tombol yang sama ikut berganti di tema malam dan `.day`.
const faceVariants = cva(
  "relative flex w-full items-center justify-center gap-2.5 border-2 transition-transform duration-100 ease-out group-hover/px:-translate-0.5 group-active/px:translate-1 group-disabled/px:translate-0 group-aria-disabled/px:translate-0 motion-reduce:transition-none",
  {
    variants: {
      tone: {
        primary: "border-primary-line bg-primary text-primary-foreground",
        secondary:
          "border-border bg-secondary text-secondary-foreground group-hover/px:border-accent-foreground group-hover/px:bg-accent group-hover/px:text-accent-foreground",
      },
      size: {
        md: "min-h-11 px-4 py-2 text-sm",
        lg: "min-h-13 px-6 py-3 text-base",
      },
    },
    defaultVariants: { tone: "primary", size: "md" },
  },
);

type FaceProps = VariantProps<typeof faceVariants> & { children: ReactNode; faceClassName?: string };

/** Tombol/link bergaya kartrid: blok bayangan tetap, wajahnya terangkat saat hover. */
export function PixelButton({
  tone = "primary",
  size = "md",
  href,
  external = false,
  rel = "noopener noreferrer",
  transitionTypes,
  children,
  className,
  faceClassName,
  ...props
}: FaceProps &
  Omit<ComponentProps<"button">, "children"> & {
    href?: string;
    /** buka di tab baru */
    external?: boolean;
    /** hanya untuk link `external` */
    rel?: string;
    /** arah sapuan saat pindah halaman, hanya untuk link di dalam situs */
    transitionTypes?: string[];
  }) {
  const face = <span className={cn(faceVariants({ tone, size }), faceClassName)}>{children}</span>;
  const variant = tone === "primary" ? "pixel" : "pixel-secondary";
  if (href?.startsWith("/")) {
    return (
      <Button asChild variant={variant} size="px" className={className}>
        <Link href={href} transitionTypes={transitionTypes}>
          {face}
        </Link>
      </Button>
    );
  }
  if (href) {
    return (
      <Button asChild variant={variant} size="px" className={className}>
        <a href={href} {...(external && { target: "_blank", rel })}>
          {face}
          {external && <span className="sr-only"> (opens in a new tab)</span>}
        </a>
      </Button>
    );
  }
  return (
    <Button variant={variant} size="px" className={className} {...props}>
      {face}
    </Button>
  );
}

/** Hanya rupa tombolnya, tanpa perilaku. Untuk lapisan dekoratif yang kliknya ditangani elemen lain. */
export function PixelPlate({
  tone = "primary",
  size = "md",
  children,
  className,
  faceClassName,
  ...props
}: FaceProps & Omit<ComponentProps<"span">, "children">) {
  return (
    <span
      className={cn(buttonVariants({ variant: tone === "primary" ? "pixel" : "pixel-secondary", size: "px" }), className)}
      {...props}
    >
      <span className={cn(faceVariants({ tone, size }), faceClassName)}>{children}</span>
    </span>
  );
}
