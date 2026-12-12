import { FarmBanner } from "@/components/farm/farm-banner";
import { FarmControls } from "@/components/farm/farm-controls";
import { FarmCards, FarmDriver, FarmWorld } from "@/components/farm/farm-view";

/**
 * Section Farm AI, sisi siang (class `day`): siaran langsung satu kebun bersama dari backend
 * (lib/farm/store.ts). Peta boleh lebih lebar dari kontainer situs (sampai 120rem).
 */
export function FarmSection() {
  return (
    // scroll-mt negatif: navigasi berhenti 70 dari 96 baris pita fajar lebih ke bawah, jadi judul,
    // robot, dan ladangnya langsung masuk layar. --band = tinggi satu baris pita (dipakai FarmBanner).
    <section
      id="farm"
      aria-labelledby="farm-title"
      className="day relative scroll-mt-[calc(-70*var(--band))] bg-background outline-none [--band:3px] lg:[--band:4px]"
    >
      <FarmDriver />
      <FarmBanner />
      <div className="mx-auto w-full max-w-site px-4 pt-10 sm:px-6 lg:px-8 lg:pt-14">
        <FarmControls />
      </div>
      <div className="mx-auto w-full max-w-[120rem] px-4 pt-6 sm:px-6 lg:px-8">
        <FarmWorld />
      </div>
      <div className="mx-auto w-full max-w-site px-4 pt-10 pb-14 sm:px-6 sm:pt-12 lg:px-8 lg:pb-20">
        <FarmCards />
      </div>
    </section>
  );
}
