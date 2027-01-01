import type { Project } from "@/lib/site/robots";
import { cn } from "@/lib/utils";

export type BotName = Project;
export type Pose = "idle" | "walk" | "cheer" | "confused" | "sleep";

/**
 * Baris lembar sprite (16 px per baris) + animasi framenya. Murni CSS, jadi robot sudah tampil
 * di HTML pertama dan tetap bergerak sebelum JavaScript selesai dimuat.
 */
const SHEET: Record<BotName, string> = {
  maze: "h-[calc(144*var(--u))] bg-[url(/assets/robot.png)]",
  farm: "h-[calc(64*var(--u))] bg-[url(/assets/farmer.png)]",
  mail: "h-[calc(48*var(--u))] bg-[url(/assets/postman.png)]",
  alcyone: "h-[calc(32*var(--u))] bg-[url(/assets/alcyone.png)]",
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
  mail: {
    walk: "motion-safe:animate-bot-4",
    idle: "translate-y-[calc(-16*var(--u))] motion-safe:animate-bot-blink",
    confused: "translate-y-[calc(-16*var(--u))] motion-safe:animate-bot-blink",
    cheer: "translate-y-[calc(-32*var(--u))] motion-safe:animate-bot-4",
    // pos tidak pernah tutup: robot ini tidak punya pose tidur
    sleep: "translate-y-[calc(-16*var(--u))] motion-safe:animate-bot-blink",
  },
  // wujud kecilnya; sosok lengkapnya SVG (components/alcyone/alcyone.tsx)
  alcyone: {
    walk: "translate-y-[calc(-16*var(--u))] motion-safe:animate-bot-4",
    idle: "motion-safe:animate-bot-blink",
    confused: "motion-safe:animate-bot-blink",
    cheer: "translate-y-[calc(-16*var(--u))] motion-safe:animate-bot-4",
    sleep: "-translate-x-1/4",
  },
};

/**
 * Keempat robot sebagai sprite 16×16 piksel. Ukurannya ikut --u (CSS px per piksel sprite)
 * dari elemen ini atau induknya, mis. className="[--u:3px]". Pose diam dipotong tipis di atas (baris itu selalu
 * kosong): pada skala pecahan, mis. saat kamera landing maju, kaki dari baris sprite di atasnya ikut terlihat.
 */
export function Bot({ name, pose = "idle", className }: { name: BotName; pose?: Pose; className?: string }) {
  return (
    <span aria-hidden className={cn("relative block size-[calc(16*var(--u))] shrink-0 overflow-hidden", pose === "idle" && "[clip-path:inset(calc(0.25*var(--u))_0_0)]", className)}>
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
