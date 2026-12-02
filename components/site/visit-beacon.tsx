"use client";

import { useEffect } from "react";
import { recordVisit } from "@/lib/maze/api";

const FLAG = "maze_visit_sent";
let sent = false;

/**
 * POST /api/visits sekali per kunjungan, dengan X-Session-Id yang sama dengan game.
 * Penanda di sessionStorage mencegah hitungan ganda dari Strict Mode, render ulang,
 * atau reload di tab yang sama. Gagal pun tidak apa-apa: ini hanya statistik.
 */
export function VisitBeacon() {
  useEffect(() => {
    if (sent) return;
    sent = true;
    try {
      if (sessionStorage.getItem(FLAG)) return;
      sessionStorage.setItem(FLAG, "1");
    } catch {
      // storage diblokir: cukup penanda di memori
    }
    recordVisit().catch(() => {});
  }, []);
  return null;
}
