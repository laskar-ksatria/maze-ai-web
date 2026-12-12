import { cn } from "@/lib/utils";

export type BotName = "maze" | "farm";
export type Pose = "idle" | "walk" | "cheer" | "confused" | "sleep";

/**
 * Baris lembar sprite (16 px per baris) + animasi framenya. Murni CSS, jadi robot sudah tampil
 * di HTML pertama dan tetap bergerak sebelum JavaScript selesai dimuat.
 */
const SHEET: Record<BotName, string> = {
  maze: "h-[calc(144*var(--u))] bg-[url(/assets/robot.png)]",
  farm: "h-[calc(64*var(--u))] bg-[url(/assets/farmer.png)]",
};
const POSE: Record<BotName, Record<Pose, string>> = {
  maze: {
    walk: "motion-safe:animate-bot-4",
    idle: "translate-y-[calc(-64*var(--u))] motion-safe:animate-bot-2",
    confused: "translate-y-[calc(-96*var(--u))] motion-safe:animate-bot-2",
    cheer: "translate-y-[calc(-128*var(--u))] motion-safe:animate-bot-3",
    // mata setengah tertutup, frame kedua pose diam
    sleep: "-translate-x-1/4 translate-y-[calc(-64*var(--u))]",
  },
  farm: {
    walk: "motion-safe:animate-bot-4",
    idle: "translate-y-[calc(-48*var(--u))] motion-safe:animate-bot-blink",
    confused: "translate-y-[calc(-48*var(--u))] motion-safe:animate-bot-blink",
    cheer: "motion-safe:animate-bot-4",
    sleep: "-translate-x-1/4 translate-y-[calc(-48*var(--u))]",
  },
};

/**
 * Robot Maze atau robot petani, 16×16 piksel. Ukurannya ikut --u (CSS px per piksel sprite)
 * dari elemen ini atau induknya, mis. className="[--u:3px]".
 */
export function Bot({ name, pose = "idle", className }: { name: BotName; pose?: Pose; className?: string }) {
  return (
    <span aria-hidden className={cn("relative block size-[calc(16*var(--u))] shrink-0 overflow-hidden", className)}>
      <span
        className={cn(
          "pixelated absolute top-0 left-0 block w-[calc(64*var(--u))] bg-size-[100%_100%] bg-no-repeat",
          SHEET[name],
          POSE[name][pose],
        )}
      />
    </span>
  );
}
