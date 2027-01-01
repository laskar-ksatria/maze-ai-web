import { Alcyone } from "@/components/alcyone/alcyone";
import { Bot } from "@/components/kit/bot";
import type { Project } from "@/lib/site/robots";
import { cn } from "@/lib/utils";

/**
 * Robot ukuran besar di depan pintunya: berdiri diam, bersorak saat terpilih. Kotaknya selalu 16×16 --u;
 * Alcyone digambar sedikit lebih besar dari kotaknya supaya badannya setinggi yang lain.
 */
export function Robot({ project, hot = false, className }: { project: Project; hot?: boolean; className?: string }) {
  if (project === "alcyone")
    return (
      <span aria-hidden className={cn("relative block size-[calc(16*var(--u))] shrink-0", className)}>
        <Alcyone mood={hot ? "hello" : "idle"} className="absolute -bottom-[calc(2.1*var(--u))] left-1/2 size-[calc(19*var(--u))] max-w-none -translate-x-1/2" />
      </span>
    );
  return <Bot name={project} pose={hot ? "cheer" : "idle"} className={className} />;
}
