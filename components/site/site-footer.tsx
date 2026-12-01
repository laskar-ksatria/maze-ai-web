export function SiteFooter() {
  return (
    <footer className="border-t border-panel pb-24 md:pb-0">
      <div className="mx-auto flex max-w-site items-center justify-between gap-4 px-4 py-4 text-sm text-muted-foreground sm:px-6 lg:px-8">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-pixel text-sand">Maze AI</span>
          <span className="hidden truncate sm:inline">· local simulation, not yet connected to a model</span>
        </p>
        <a
          href="#top"
          className="flex min-h-11 shrink-0 items-center gap-2 text-sand transition-colors hover:text-amber focus-visible:outline-2 focus-visible:outline-amber active:text-butter"
        >
          Back to top ↑
        </a>
      </div>
    </footer>
  );
}
