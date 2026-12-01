import { NavLogo } from "@/components/site/sprites";
import { PixelButton } from "@/components/ui/pixel-button";

export function SiteNav() {
  return (
    <nav
      aria-label="Main"
      className="relative z-40 border-b border-panel bg-night pt-[env(safe-area-inset-top)]"
    >
      <div className="mx-auto flex max-w-site items-center justify-between gap-6 px-4 py-2 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="flex min-h-11 items-center gap-2.5 text-sand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
        >
          <NavLogo />
          <span className="font-pixel text-base">Maze AI</span>
          <span className="hidden border border-wall px-1.5 py-0.5 text-xs text-muted-foreground sm:inline">
            demo v1.0
          </span>
        </a>
        <PixelButton href="#demo" className="mr-1 hidden md:inline-flex">
          Watch the demo
        </PixelButton>
      </div>
    </nav>
  );
}
