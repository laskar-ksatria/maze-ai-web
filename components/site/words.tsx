import { cn } from "@/lib/utils";

/** Judul yang kata-katanya melompat masuk satu per satu (motion-director.tsx). Terbaca utuh tanpa JS. */
export function Words({
  as: Tag = "h2",
  text,
  id,
  className,
}: {
  as?: "h2" | "h3" | "p";
  text: string;
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} data-words className={cn("font-pixel text-balance", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(" ").map((word, i) => (
          <span key={i}>
            {i > 0 && " "}
            <span data-word className="inline-block">
              {word}
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
