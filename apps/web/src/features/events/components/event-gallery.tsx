"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, Images, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Animated event photo showcase (1–5 images) with bento-balanced grid, staggered scroll reveal,
 * hover zoom + expand pill, and a directional-transition lightbox with filmstrip navigation.
 */
export function EventGallery({ urls, title }: { urls: string[]; title: string }) {
  const [state, setState] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const open = state !== null;
  const index = state?.index ?? 0;
  const dir = state?.dir ?? 1;
  const current = open ? urls[index] : undefined;

  const step = useCallback(
    (d: 1 | -1) =>
      setState((prev) =>
        prev === null ? null : { index: (prev.index + d + urls.length) % urls.length, dir: d },
      ),
    [urls.length],
  );

  const jumpTo = useCallback((nextIndex: number) => {
    setState((prev) => ({
      index: nextIndex,
      dir: prev && nextIndex < prev.index ? -1 : 1,
    }));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  if (urls.length === 0) return null;

  // Balanced responsive grid for 1..5 images so there are never awkward lone orphans.
  const gridClass =
    urls.length === 1
      ? "grid-cols-1"
      : urls.length === 2 || urls.length === 4
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-2 sm:grid-cols-6";

  const itemSpanClass = (i: number) => {
    if (urls.length === 3) {
      return i === 0
        ? "col-span-2 sm:col-span-6 aspect-[16/9]"
        : "col-span-1 sm:col-span-3 aspect-[4/3]";
    }
    if (urls.length === 5) {
      return i < 2
        ? "col-span-1 sm:col-span-3 aspect-[16/10]"
        : "col-span-1 sm:col-span-2 aspect-[4/3]";
    }
    return urls.length === 1 ? "aspect-[16/9]" : "aspect-[4/3]";
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-muted-foreground inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
          <Images className="text-primary size-4" aria-hidden="true" />
          Event gallery
        </h2>
        <span className="num text-muted-foreground text-xs">
          {urls.length} {urls.length === 1 ? "photo" : "photos"}
        </span>
      </div>
      <ul className={cn("grid gap-3", gridClass)}>
        {urls.map((url, i) => (
          <m.li
            key={url}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: "0px 0px -6% 0px" }}
            transition={{ duration: 0.55, delay: i * 0.07, ease: EASE }}
            className={cn("min-w-0", itemSpanClass(i))}
          >
            <button
              type="button"
              onClick={() => setState({ index: i, dir: 1 })}
              className="bg-surface-2 focus-visible:ring-ring shadow-xs group relative block size-full overflow-hidden rounded-xl border transition-shadow duration-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2"
              aria-label={`View ${title} photo ${i + 1}`}
            >
              <Image
                src={url}
                alt={`${title} photo ${i + 1}`}
                fill
                sizes="(max-width: 640px) 100vw, 50vw"
                className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex translate-y-1.5 items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
              >
                <Expand className="size-3" />
                View
              </span>
            </button>
          </m.li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={(o) => !o && setState(null)}>
        <DialogContent
          className="max-w-[min(96vw,1120px)] border-none bg-transparent p-0 shadow-none [&>button]:hidden"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">
            {title} — photo {index + 1} of {urls.length}
          </DialogTitle>
          {current ? (
            <figure className="relative flex flex-col items-center gap-3">
              <div className="relative h-[74vh] w-full overflow-hidden rounded-xl">
                <AnimatePresence mode="wait" initial={false} custom={dir}>
                  <m.div
                    key={current}
                    custom={dir}
                    initial={{ opacity: 0, x: dir * 32, scale: 0.985 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: dir * -32, scale: 0.985 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="relative size-full"
                  >
                    <Image
                      src={current}
                      alt={`${title} photo ${index + 1}`}
                      fill
                      sizes="96vw"
                      className="rounded-xl object-contain"
                      priority
                    />
                  </m.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-black/70 px-3 py-2 text-white backdrop-blur-md">
                {urls.length > 1 ? (
                  <div className="flex items-center gap-1.5">
                    {urls.map((thumb, i) => (
                      <button
                        key={thumb}
                        type="button"
                        onClick={() => jumpTo(i)}
                        aria-label={`Go to photo ${i + 1}`}
                        className={cn(
                          "relative h-9 w-12 overflow-hidden rounded-md border transition-all",
                          i === index
                            ? "border-sky-300 ring-2 ring-sky-300/60"
                            : "border-white/20 opacity-60 hover:opacity-100",
                        )}
                      >
                        <Image src={thumb} alt="" fill sizes="48px" className="object-cover" />
                      </button>
                    ))}
                  </div>
                ) : null}
                <span className="num px-1.5 text-xs text-white/80">
                  {index + 1} / {urls.length}
                </span>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2"
                onClick={() => setState(null)}
                aria-label="Close"
              >
                <X className="size-4" />
              </Button>
              {urls.length > 1 ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute left-2 top-1/2 -translate-y-1/2"
                    onClick={() => step(-1)}
                    aria-label="Previous"
                  >
                    <ChevronLeft className="size-5" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute right-2 top-1/2 -translate-y-1/2"
                    onClick={() => step(1)}
                    aria-label="Next"
                  >
                    <ChevronRight className="size-5" />
                  </Button>
                </>
              ) : null}
            </figure>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
