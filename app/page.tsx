import type { Viewport } from "next";
import { LineUp } from "@/components/landing/line-up";
import { OldLinks } from "@/components/landing/old-links";
import { MotionDirector } from "@/components/site/motion-director";
import { PageWipe } from "@/components/site/page-wipe";
import { SiteFooter } from "@/components/site/site-footer";

export const viewport: Viewport = { themeColor: "#0d0f14" };

/** Landing: pilih satu dari empat robot. Di bawahnya malam untuk semuanya. */
export default function Home() {
  return (
    <PageWipe>
      <LineUp end={<SiteFooter />} />
      <OldLinks />
      <MotionDirector />
    </PageWipe>
  );
}
