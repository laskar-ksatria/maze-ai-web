import { Hero } from "@/components/site/hero";
import { DemoSection } from "@/components/site/demo-section";
import { FarmSection } from "@/components/site/farm-section";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteNav } from "@/components/site/site-nav";
import { Courier } from "@/components/site/courier";
import { DemoBar } from "@/components/demo/demo-controls";
import { MotionDirector } from "@/components/site/motion-director";
import { VisitBeacon } from "@/components/site/visit-beacon";

export default function Home() {
  return (
    <>
      <a
        href="#demo"
        className="sr-only z-50 bg-amber px-4 py-3 font-pixel text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to the demos
      </a>
      <SiteNav />
      <main id="main">
        <Hero />
        <DemoSection />
        <FarmSection />
      </main>
      <SiteFooter />
      <DemoBar />
      <Courier />
      <MotionDirector />
      <VisitBeacon />
    </>
  );
}
