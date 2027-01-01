"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Bot, type Pose } from "@/components/kit/bot";
import { useFarmerAsleep, useGameResult, useGameStatus, useMail } from "@/lib/hooks";
import { Traveller } from "@/components/site/page-wipe";
import { ROBOTS, type Project } from "@/lib/site/robots";

// kelipatan 16 px: 1 piksel robot = 1/16 em, jadi selalu bilangan bulat dan tajam
const TITLE_SIZE = "text-[3rem] sm:text-[4rem] lg:text-[5rem] xl:text-[6rem]";

/** Robot labirin ikut game-nya: berjalan selama AI main, melompat kalau berhasil keluar. */
function MazeMascot() {
  const status = useGameStatus();
  const result = useGameResult();
  const pose: Pose = status === "running" ? "walk" : status === "done" && result?.reason === "exit" ? "cheer" : "idle";
  return <Bot name="maze" pose={pose} />;
}

/** Petani ikut robot di kebun: tidur selama ia tidur di rumah. */
function FarmMascot() {
  return <Bot name="farm" pose={useFarmerAsleep() ? "sleep" : "idle"} />;
}

/** Robot pos bersorak saat surat dari pengunjung ini selesai dicap. */
function MailMascot() {
  const mine = useMail((v) => v.isMine && (v.phase === "verdict" || v.phase === "leave"));
  return <Bot name="mail" pose={mine ? "cheer" : "idle"} />;
}

/** Alcyone tidak memakai judul ini: ia berdiri di atas jendela chat-nya (components/alcyone/chat-window.tsx). */
const MASCOT: Record<Exclude<Project, "alcyone">, () => ReactNode> = { maze: MazeMascot, farm: FarmMascot, mail: MailMascot };

/**
 * Judul halaman dengan robotnya berdiri di samping kanan, sejajar garis dasar huruf. Robot ini yang
 * berjalan dari landing, dan dari ajakan di akhir halaman lain (lihat page-wipe.tsx).
 */
export function ProjectTitle({ project, id, className }: { project: keyof typeof MASCOT; id: string; className?: string }) {
  const Mascot = MASCOT[project];
  const { name } = ROBOTS[project];
  return (
    <div className={cn("flex w-fit items-end gap-x-[0.25em] font-pixel", TITLE_SIZE, className)}>
      <h1 id={id} className="leading-[0.9]">
        <span className="sr-only">{name}</span>
        <span aria-hidden className="flex gap-x-[0.5em] [text-shadow:0.0625em_0.0625em_0_var(--drop)]">
          {name.split(" ").map((word) => (
            <span key={word} className="block">
              {word}
            </span>
          ))}
        </span>
      </h1>
      {/* mb: garis dasar huruf ada 0.0625em di atas tepi bawah baris (metrik Silkscreen) */}
      <Traveller robot={project}>
        <span className="mb-[0.0625em] block shrink-0 [--u:0.0625em]">
          <Mascot />
        </span>
      </Traveller>
    </div>
  );
}
