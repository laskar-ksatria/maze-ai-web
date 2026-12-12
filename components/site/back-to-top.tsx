"use client";

import type { ReactNode } from "react";
import { glideTo } from "@/lib/site/journey";

/** Link ke hero dengan gulir halus yang sama dengan pemilih proyek. */
export function BackToTop({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <a
      href="#top"
      className={className}
      onClick={(e) => {
        const top = document.getElementById("top");
        if (!top || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (window.location.hash) window.history.pushState(null, "", window.location.pathname + window.location.search);
        glideTo(top);
      }}
    >
      {children}
    </a>
  );
}
