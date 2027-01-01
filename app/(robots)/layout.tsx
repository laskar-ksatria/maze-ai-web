import type { ReactNode } from "react";
import { SkipLink } from "@/components/site/skip-link";
import { SiteNav } from "@/components/site/site-nav";

/** Kerangka halaman robot: navigasinya tetap di tempat selama isinya disapu berganti. */
export default function RobotsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SkipLink />
      <SiteNav />
      {children}
    </>
  );
}
