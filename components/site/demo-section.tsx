import { DemoControls } from "@/components/demo/demo-controls";
import { MazeView } from "@/components/demo/maze-view";

export function DemoSection() {
  return (
    // lg:min-h: tanpa terminal inline, halaman bisa terlalu pendek di layar tinggi sehingga
    // scroll dari robot pemandu tidak bisa membawa kontrol demo ke atas layar.
    <section
      id="demo"
      aria-labelledby="demo-title"
      className="mx-auto flex w-full max-w-site -scroll-mt-6 flex-col gap-6 px-4 pt-8 pb-16 sm:gap-10 sm:px-6 lg:-scroll-mt-22 lg:min-h-[calc(100dvh+1rem)] lg:px-8 lg:pt-24 lg:pb-36"
    >
      <h2 id="demo-title" className="sr-only">
        Live demo
      </h2>
      <DemoControls />
      <MazeView />
    </section>
  );
}
