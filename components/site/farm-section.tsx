import { FarmBanner } from "@/components/farm/farm-banner";
import { FarmControls } from "@/components/farm/farm-controls";
import { FarmCards, FarmDriver, FarmWorld } from "@/components/farm/farm-view";

/**
 * Section Farm AI di bawah demo maze. Masih desain: robot dijalankan aturan prioritas di browser.
 * Peta boleh lebih lebar dari kontainer situs (sampai 120rem), sisanya tetap selebar kontainer.
 */
export function FarmSection() {
  return (
    <section id="farm" aria-labelledby="farm-title">
      <FarmDriver />
      <FarmBanner />
      <div className="mx-auto w-full max-w-site px-4 pt-10 sm:px-6 lg:px-8 lg:pt-16">
        <FarmControls />
      </div>
      <div className="mx-auto w-full max-w-[120rem] px-4 pt-6 sm:px-6 lg:px-8">
        <FarmWorld />
      </div>
      <div className="mx-auto w-full max-w-site px-4 pt-8 pb-16 sm:px-6 sm:pt-10 lg:px-8 lg:pb-28">
        <FarmCards />
      </div>
    </section>
  );
}
