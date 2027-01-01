import { MazeWalk } from "@/components/demo/maze-walk";
import { Words } from "@/components/site/words";

const CAPTIONS = [
  {
    title: "It sees one cell around it",
    text: "No map, no view from above. At each stop it learns only what is right next to it.",
  },
  {
    title: "What it sees, it maps",
    text: "Every cell it passes stays in its head, drawn here in outline. Dark means unknown.",
  },
  {
    title: "Dead end, so it backs up",
    text: "With nowhere left to go, it walks back to the last fork and tries the other way.",
  },
  {
    title: "Then the exit is next to it",
    text: "It can't tell how close it was until the last step. Some of the maze stays dark.",
  },
];

/** Penjelasan di bawah demo: bagaimana robotnya menemukan jalan keluar, di labirin contoh yang digerakkan gulir. */
export function MazeStory() {
  return (
    <section aria-labelledby="maze-how" className="relative border-t-2 border-wall bg-night">
      <MazeWalk
        captions={CAPTIONS}
        note="Drawn example, not live"
        intro={<Words id="maze-how" text="How it finds the way out" className="text-lg leading-tight text-amber sm:text-2xl xl:text-[2rem] [@media(min-width:35rem)_and_(max-height:30rem)]:text-base" />}
      />
    </section>
  );
}
