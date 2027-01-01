"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ROBOTS, type Project } from "@/lib/site/robots";

const MOVED: Record<string, Project> = { "#demo": "maze", "#maze": "maze", "#farm": "farm", "#mail": "mail", "#alcyone": "alcyone" };

/** Tautan lama ke section (mis. /#farm) diarahkan ke halaman barunya. Hash tidak sampai ke server, jadi di sini. */
export function OldLinks() {
  const router = useRouter();
  useEffect(() => {
    const project = MOVED[window.location.hash];
    if (project) router.replace(ROBOTS[project].href);
  }, [router]);
  return null;
}
