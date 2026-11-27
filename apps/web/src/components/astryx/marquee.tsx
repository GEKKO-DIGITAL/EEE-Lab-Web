import { cn } from "@/lib/utils";

/**
 * Infinite horizontal ticker, CSS only (no JS). Pauses on hover and stops entirely for reduced
 * motion. Content is duplicated for a seamless loop; the copy is hidden from assistive tech.
 */
export function Marquee({
  items,
  className,
  speed = 45,
}: {
  items: readonly string[];
  className?: string;
  /** Seconds for one full loop. */
  speed?: number;
}) {
  const row = (hidden: boolean) => (
    <ul
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center gap-10 pr-10"
      style={{ animation: `marquee ${speed}s linear infinite` }}
    >
      {items.map((t) => (
        <li key={t} className="num flex items-center gap-10 text-xs uppercase tracking-[0.2em]">
          <span>{t}</span>
          <span aria-hidden="true" className="bg-primary/60 size-1 rounded-full" />
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className={cn(
        "text-muted-foreground group flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]",
        "[&:hover_ul]:[animation-play-state:paused]",
        className,
      )}
    >
      {row(false)}
      {row(true)}
    </div>
  );
}
