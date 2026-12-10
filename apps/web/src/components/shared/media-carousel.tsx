"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MediaCarouselItem = {
  id: string;
  href: string;
  title: string;
  imageUrl: string | null;
  meta?: string | null;
  summary?: string | null;
  badge?: string | null;
};

const AUTO_MS = 6000;

export function MediaCarousel({
  items,
  label,
  className,
  mediaClassName,
  variant = "card",
  intervalMs = AUTO_MS,
  phaseMs = 0,
}: {
  items: MediaCarouselItem[];
  /** Accessible name for the carousel region. */
  label: string;
  className?: string;
  /** Optional classes applied to the slide media container (e.g. to cap banner height). */
  mediaClassName?: string;
  /** `photo` = image slide with a small caption under it (gallery). */
  variant?: "card" | "photo";
  /** Autoplay interval. Give paired carousels the same interval and different `phaseMs`. */
  intervalMs?: number;
  /** Wall-clock offset of each tick (e.g. half the interval so two carousels alternate). */
  phaseMs?: number;
}) {
  const listId = useId();
  const scrollerRef = useRef<HTMLUListElement>(null);
  const indexRef = useRef(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;

  const scrollTo = useCallback(
    (i: number) => {
      const el = scrollerRef.current;
      if (!el || count === 0) return;
      const target = ((i % count) + count) % count;
      // Slides are exactly one viewport wide with no gap, so the offset is index × width.
      // (offsetLeft depends on the offsetParent and left a sliver of the previous slide.)
      el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" });
      indexRef.current = target;
      setIndex(target);
    },
    [count],
  );

  const go = useCallback(
    (dir: -1 | 1) => {
      scrollTo(indexRef.current + dir);
    },
    [scrollTo],
  );

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => {
      if (el.clientWidth === 0 || count === 0) return;
      const best = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
      indexRef.current = best;
      setIndex(best);
    };
    // Keep the active slide pinned when the viewport (and so slide width) changes.
    const onResize = () => {
      el.scrollTo({ left: indexRef.current * el.clientWidth, behavior: "auto" });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [count]);

  useEffect(() => {
    if (paused || count <= 1) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    // Ticks are locked to the wall clock (period `intervalMs`, phase `phaseMs`), so paired
    // carousels with the same interval and different phases always alternate — even after
    // one of them is paused by hover/focus and resumes.
    let timeoutId: number | undefined;
    const schedule = () => {
      const now = Date.now();
      const next = Math.ceil((now - phaseMs + 1) / intervalMs) * intervalMs + phaseMs;
      timeoutId = window.setTimeout(() => {
        scrollTo(indexRef.current + 1);
        schedule();
      }, next - now);
    };
    schedule();
    return () => window.clearTimeout(timeoutId);
  }, [paused, count, scrollTo, intervalMs, phaseMs]);

  if (count === 0) return null;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className={cn("flex h-full w-full flex-col gap-3", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <ul
        id={listId}
        ref={scrollerRef}
        className="scrollbar-none flex min-h-0 flex-1 snap-x snap-mandatory gap-0 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-live="polite"
      >
        {items.map((item, i) => (
          <li
            key={item.id}
            className="w-full shrink-0 snap-start snap-always self-stretch"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index ? true : undefined}
          >
            <Link
              href={item.href}
              className="glow-card bg-card ease-out-quart hover:border-foreground/20 group flex h-full flex-col overflow-hidden rounded-lg border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div
                className={cn(
                  "bg-surface-2 relative aspect-[2/1] w-full shrink-0 overflow-hidden",
                  mediaClassName,
                )}
              >
                {item.imageUrl ? (
                  variant === "photo" ? (
                    <>
                      <Image
                        src={item.imageUrl}
                        alt=""
                        aria-hidden="true"
                        fill
                        sizes="(max-width: 1024px) 100vw, 40vw"
                        className="saturate-125 scale-110 object-cover opacity-55 blur-2xl brightness-90 dark:opacity-45 dark:brightness-75"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10"
                      />
                      <Image
                        src={item.imageUrl}
                        alt={item.title}
                        fill
                        sizes="(max-width: 1024px) 100vw, 40vw"
                        priority={i === 0}
                        className="relative z-10 object-contain object-center drop-shadow-md transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </>
                  ) : (
                    <Image
                      src={item.imageUrl}
                      alt={item.title}
                      fill
                      sizes="(max-width: 1024px) 100vw, 40vw"
                      priority={i === 0}
                      className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  )
                ) : (
                  <div className="dotted-slot absolute inset-0" />
                )}
                {variant === "card" ? (
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                ) : null}
                {item.badge ? (
                  <span className="bg-background/90 absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              {/* Fixed 3-line footer so Events + Gallery card bottoms align. */}
              <div className="grid min-h-[3.75rem] grid-rows-3 gap-0.5 px-3 py-2">
                <span className="num text-muted-foreground truncate text-[10px] font-semibold uppercase tracking-[0.12em]">
                  {item.meta || "\u00a0"}
                </span>
                <span className="group-hover:text-primary truncate text-balance text-sm font-semibold leading-snug">
                  {item.title}
                </span>
                <span className="text-muted-foreground truncate text-xs leading-relaxed">
                  {item.summary || "\u00a0"}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {/* Always reserve control-row height so paired carousels align. */}
      <div
        className={cn(
          "flex min-h-8 items-center justify-center gap-2.5",
          count <= 1 && "invisible",
        )}
        aria-hidden={count <= 1 ? true : undefined}
      >
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-controls={listId}
          aria-label="Previous"
          onClick={() => go(-1)}
          tabIndex={count <= 1 ? -1 : undefined}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <div className="flex items-center" role="tablist" aria-label={`${label} slides`}>
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Go to slide ${i + 1}`}
              tabIndex={count <= 1 ? -1 : undefined}
              className="inline-flex items-center justify-center p-2"
              onClick={() => scrollTo(i)}
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-[width,background-color]",
                  i === index
                    ? "bg-primary w-4"
                    : "bg-muted-foreground/35 hover:bg-muted-foreground/55 w-1.5",
                )}
              />
            </button>
          ))}
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-controls={listId}
          aria-label="Next"
          onClick={() => go(1)}
          tabIndex={count <= 1 ? -1 : undefined}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
