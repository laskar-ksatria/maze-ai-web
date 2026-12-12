import { DemoControls } from "@/components/demo/demo-controls";
import { MazeView } from "@/components/demo/maze-view";

export function DemoSection() {
  return (
    // Section Farm AI di bawahnya membuat halaman cukup panjang, jadi tidak perlu min-h lagi
    // supaya scroll dari robot pemandu bisa membawa kontrol demo ke atas layar.
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="mx-auto flex w-full max-w-site -scroll-mt-6 flex-col gap-6 px-4 pt-8 pb-16 sm:gap-10 sm:px-6 lg:-scroll-mt-22 lg:px-8 lg:pt-24 lg:pb-28"
    >
      <h2 id="demo-title" className="sr-only">
        Live demo
      </h2>
      <DemoControls />
      <MazeView />
    </section>
  );
}
