"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Bot, type Pose } from "@/components/kit/bot";
import { useFarmerAsleep, useGameResult, useGameStatus } from "@/lib/hooks";
import { onTrip, type Project } from "@/lib/site/journey";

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

/**
 * Judul section dengan robotnya berdiri di samping kanan, sejajar garis dasar huruf. Bila robot
 * datang dari hero (site/courier.tsx), tempatnya kosong dulu sampai robot mendarat.
 */
export function ProjectTitle({ project, id, name, className }: { project: Project; id: string; name: string; className?: string }) {
  const [bot, setBot] = useState<"home" | "away" | "landed">("home");

  useEffect(
    () =>
      onTrip((phase, trip) => {
        if (trip.project !== project || !trip.from) return;
        setBot(phase === "start" ? "away" : phase === "arrive" ? "landed" : "home");
      }),
    [project],
  );

  return (
    <div
      data-bot-state={bot}
      className={cn("group/title flex w-fit items-end gap-x-[0.25em] font-pixel", TITLE_SIZE, className)}
    >
      <h2 id={id} className="leading-[0.9]">
        <span className="sr-only">{name}</span>
        <span aria-hidden data-jump className="flex gap-x-[0.5em] [text-shadow:0.0625em_0.0625em_0_var(--drop)]">
          {name.split(" ").map((word) => (
            <span key={word} className="block">
              {word}
            </span>
          ))}
        </span>
      </h2>
      {/* mb: garis dasar huruf ada 0.0625em di atas tepi bawah baris (metrik Silkscreen) */}
      <span
        data-perch={project}
        className="mb-[0.0625em] block shrink-0 [--u:0.0625em] group-data-[bot-state=away]/title:opacity-0"
      >
        <span className="block group-data-[bot-state=landed]/title:motion-safe:animate-bot-land">
          {project === "maze" ? <MazeMascot /> : <FarmMascot />}
        </span>
      </span>
    </div>
  );
}
