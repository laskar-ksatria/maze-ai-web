import { cn } from "@/lib/utils";
import { Bot, type BotName } from "@/components/kit/bot";

export type SceneLight = "night" | "day";

/** Sisi robot terhadap garis tengah; kelas lengkap karena Tailwind membacanya sebagai teks. */
const SPOT: Record<BotName, { side: string; gone: string; idle: string; cheer: string; delay: string }> = {
  maze: {
    side: "right-[calc(50%+6*var(--s))]",
    gone: "group-data-[gone=maze]/hero:opacity-0",
    idle: "group-data-[hot=maze]/hero:hidden",
    cheer: "group-data-[hot=maze]/hero:block",
    delay: "[animation-delay:260ms]",
  },
  farm: {
    side: "left-[calc(50%+6*var(--s))]",
    gone: "group-data-[gone=farm]/hero:opacity-0",
    idle: "group-data-[hot=farm]/hero:hidden",
    cheer: "group-data-[hot=farm]/hero:block",
    delay: "[animation-delay:380ms]",
  },
};

const Z = "M0 0h4v1h-1v1h-1v1h2v1h-4v-1h1v-1h1v-1h-2z";

/** "Z" 4×4 piksel yang naik dari kepala robot yang tidur. */
function Snooze({ light }: { light: SceneLight }) {
  return (
    <svg
      viewBox="0 0 5 5"
      shapeRendering="crispEdges"
      className="absolute -top-[calc(3*var(--u))] -right-[calc(2*var(--u))] size-[calc(5*var(--u)*0.75)] motion-safe:animate-snooze"
    >
      <path d={Z} transform="translate(1 1)" className={light === "night" ? "fill-ink/40" : "fill-milk"} />
      <path d={Z} className={light === "night" ? "fill-milk" : "fill-bark"} />
    </svg>
  );
}

/**
 * Robot di garis tanah diorama (hero dan footer): bangun di jam kerjanya, tidur di jam satunya.
 * Posisi dan ukurannya dari --s, --u, dan --ground milik induknya.
 */
export function SceneBot({ name, light, drop = true }: { name: BotName; light: SceneLight; drop?: boolean }) {
  const awake = (name === "maze") === (light === "night");
  const spot = SPOT[name];
  return (
    <div data-bot={name} className={cn("absolute bottom-[calc(var(--ground)-var(--u))]", spot.side, spot.gone)}>
      <div className={cn("relative", drop && "motion-safe:animate-bot-drop", drop && spot.delay)}>
        {awake ? (
          <>
            <Bot name={name} className={spot.idle} />
            <span className={cn("hidden motion-safe:animate-bot-hop", spot.cheer)}>
              <Bot name={name} pose="cheer" />
            </span>
          </>
        ) : (
          <>
            <Bot name={name} pose="sleep" className={light === "night" ? "brightness-50 saturate-75" : ""} />
            <Snooze light={light} />
          </>
        )}
      </div>
    </div>
  );
}
