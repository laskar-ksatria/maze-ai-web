import type { CSSProperties } from "react";
import { Alcyone } from "@/components/alcyone/alcyone";
import { Bot } from "@/components/kit/bot";
import { ORDER, type Project } from "@/lib/site/robots";

const Z = "M0 0h4v1h-1v1h-1v1h2v1h-4v-1h1v-1h1v-1h-2z";

/**
 * Robot di garis tanah diorama malam (lib/scene/diorama.ts), berjejer seurut ORDER di sekitar tengah layar.
 * `asleep` = mata tertutup, redup, dan huruf "Z" 4×4 piksel naik dari kepalanya. Ukuran dan jaraknya dari
 * --u, --gap, dan --ground milik induknya.
 */
export function SceneBot({ name, asleep = false }: { name: Project; asleep?: boolean }) {
  const slot = ORDER.indexOf(name) - (ORDER.length - 1) / 2;
  return (
    <div
      data-bot={name}
      style={{ "--slot": slot } as CSSProperties}
      className="absolute bottom-[calc(var(--ground)-var(--u))] left-[calc(50%+var(--slot)*var(--gap)-8*var(--u))] size-[calc(16*var(--u))]"
    >
      {name === "alcyone" ? (
        <Alcyone mood="read" className="absolute -bottom-[calc(2.1*var(--u))] left-1/2 size-[calc(19*var(--u))] max-w-none -translate-x-1/2" />
      ) : (
        <Bot name={name} pose={asleep ? "sleep" : "idle"} className={asleep ? "brightness-50 saturate-75" : undefined} />
      )}
      {asleep && (
        <svg
          aria-hidden
          viewBox="0 0 5 5"
          shapeRendering="crispEdges"
          className="absolute -top-[calc(3*var(--u))] -right-[calc(2*var(--u))] size-[calc(5*var(--u)*0.75)] motion-safe:animate-snooze"
        >
          <path d={Z} transform="translate(1 1)" className="fill-ink/40" />
          <path d={Z} className="fill-milk" />
        </svg>
      )}
    </div>
  );
}
