"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import type { GalleryPhotoPublic } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Uniform aligned gallery grid with staggered reveal and keyboard-navigable lightbox. */
export function PhotoGrid({ photos }: { photos: GalleryPhotoPublic[] }) {
  const [state, setState] = useState<{ index: number; dir: 1 | -1 } | null>(null);
  const open = state !== null;
  const index = state?.index ?? 0;
  const dir = state?.dir ?? 1;
  const current = open ? photos[index] : undefined;

  const step = useCallback(
    (d: 1 | -1) =>
      setState((prev) =>
        prev === null ? null : { index: (prev.index + d + photos.length) % photos.length, dir: d },
      ),
    [photos.length],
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

  const colsClass =
    photos.length === 1
      ? "grid-cols-1 max-w-3xl"
      : photos.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : photos.length === 4
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <>
      <ul className={cn("grid gap-4", colsClass)}>
        {photos.map((p, i) => (
          <m.li
            key={p.id}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: "0px 0px -6% 0px" }}
            transition={{ duration: 0.5, delay: Math.min(i, 8) * 0.05, ease: EASE }}
            className="min-w-0"
          >
            <button
              type="button"
              onClick={() => setState({ index: i, dir: 1 })}
              className="bg-surface-2 focus-visible:ring-ring shadow-xs group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border transition-shadow duration-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2"
              aria-label={p.caption ?? `Photo ${i + 1}`}
            >
              <Image
                src={p.url}
                alt={p.caption ?? ""}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-cover object-[50%_25%] transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                loading={i < 8 ? "eager" : "lazy"}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              />
              {p.caption ? (
                <span className="pointer-events-none absolute inset-x-3 bottom-2.5 truncate text-left text-xs font-medium text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  {p.caption}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex translate-y-1 items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-0 backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
                >
                  <Expand className="size-3" />
                  View
                </span>
              )}
            </button>
          </m.li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={(o) => !o && setState(null)}>
        <DialogContent
          className="max-w-[min(96vw,1200px)] border-none bg-transparent p-0 shadow-none [&>button]:hidden"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">{current?.caption ?? "Photo"}</DialogTitle>
          {current ? (
            <figure className="relative flex flex-col items-center gap-3">
              <div className="relative h-[76vh] w-full overflow-hidden rounded-xl">
                <AnimatePresence mode="wait" initial={false} custom={dir}>
                  <m.div
                    key={current.id}
                    custom={dir}
                    initial={{ opacity: 0, x: dir * 32, scale: 0.985 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: dir * -32, scale: 0.985 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="relative size-full"
                  >
                    <Image
                      src={current.url}
                      alt={current.caption ?? ""}
                      fill
                      sizes="96vw"
                      className="rounded-xl object-contain"
                      priority
                    />
                  </m.div>
                </AnimatePresence>
              </div>
              <div className="flex flex-col items-center gap-2 rounded-xl bg-black/70 px-3 py-2 text-white backdrop-blur-md">
                {current.caption ? (
                  <figcaption className="text-center text-sm">{current.caption}</figcaption>
                ) : null}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {photos.length > 1 && photos.length <= 12
                    ? photos.map((thumb, i) => (
                        <button
                          key={thumb.id}
                          type="button"
                          onClick={() => jumpTo(i)}
                          aria-label={`Go to photo ${i + 1}`}
                          className={cn(
                            "relative h-8 w-11 overflow-hidden rounded border transition-all",
                            i === index
                              ? "border-sky-300 ring-2 ring-sky-300/60"
                              : "border-white/20 opacity-60 hover:opacity-100",
                          )}
                        >
                          <Image
                            src={thumb.url}
                            alt=""
                            fill
                            sizes="44px"
                            className="object-cover"
                          />
                        </button>
                      ))
                    : null}
                  <span className="num px-1.5 text-xs text-white/80">
                    {index + 1} / {photos.length}
                  </span>
                </div>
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
              {photos.length > 1 ? (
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
    </>
  );
}
