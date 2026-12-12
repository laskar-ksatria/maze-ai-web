import { SiteNav } from "@/components/site/site-nav";
import { Hero } from "@/components/site/hero";
import { DemoSection } from "@/components/site/demo-section";
import { FarmSection } from "@/components/site/farm-section";
import { SiteFooter } from "@/components/site/site-footer";
import { DemoBar } from "@/components/demo/demo-controls";
import { MotionDirector } from "@/components/site/motion-director";
import { HeroGuide } from "@/components/site/hero-guide";
import { VisitBeacon } from "@/components/site/visit-beacon";

export default function Home() {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 bg-amber px-4 py-3 font-pixel text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteNav />
      <main id="main">
        <Hero />
        <DemoSection />
        <FarmSection />
      </main>
      <SiteFooter />
      <DemoBar />
      {/* robot pemandu melayang, hanya tablet & desktop */}
      <HeroGuide className="hidden md:flex" />
      <MotionDirector />
      <VisitBeacon />
    </>
  );
}
