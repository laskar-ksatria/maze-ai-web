"use client";

import type { ReactNode } from "react";
import { glideTo } from "@/lib/site/scroll";

/** Link ke atas halaman ini ([data-page] di page-wipe.tsx). */
export function BackToTop({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <a
      href="#top"
      className={className}
      onClick={(e) => {
        // bukan getElementById: halaman lain yang disembunyikan Activity juga masih ada di DOM
        const top = e.currentTarget.closest<HTMLElement>("[data-page]");
        if (!top || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        glideTo(top);
      }}
    >
      {children}
    </a>
  );
}
