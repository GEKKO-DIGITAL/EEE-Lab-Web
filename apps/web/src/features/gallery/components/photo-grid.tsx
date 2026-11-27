"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

import type { GalleryPhotoPublic } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** Masonry-ish responsive grid with a keyboard-navigable lightbox. */
export function PhotoGrid({ photos }: { photos: GalleryPhotoPublic[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const open = index !== null;
  const current = index !== null ? photos[index] : undefined;

  const step = useCallback(
    (d: 1 | -1) => setIndex((i) => (i === null ? null : (i + d + photos.length) % photos.length)),
    [photos.length],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  return (
    <>
      <ul className="columns-2 gap-3 sm:columns-3 lg:columns-4 [&>li]:mb-3 [&>li]:break-inside-avoid">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setIndex(i)}
              className="bg-surface-2 focus-visible:ring-ring group relative block w-full overflow-hidden rounded-lg border focus-visible:outline-none focus-visible:ring-2"
              style={{ aspectRatio: `${p.width} / ${p.height}` }}
              aria-label={p.caption ?? `Photo ${i + 1}`}
            >
              <Image
                src={p.url}
                alt={p.caption ?? ""}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                loading={i < 8 ? "eager" : "lazy"}
              />
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={open} onOpenChange={(o) => !o && setIndex(null)}>
        <DialogContent
          className="max-w-[min(96vw,1200px)] border-none bg-transparent p-0 shadow-none [&>button]:hidden"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">{current?.caption ?? "Photo"}</DialogTitle>
          {current ? (
            <figure className="relative flex flex-col items-center gap-3">
              <div
                className="relative max-h-[82vh] w-full"
                style={{ aspectRatio: `${current.width} / ${current.height}` }}
              >
                <Image
                  src={current.url}
                  alt={current.caption ?? ""}
                  fill
                  sizes="96vw"
                  className="rounded-lg object-contain"
                  priority
                />
              </div>
              <div className="flex flex-col items-center gap-1 rounded-lg bg-black/60 px-3 py-1.5 text-white backdrop-blur">
                {current.caption ? (
                  <figcaption className="text-center text-sm">{current.caption}</figcaption>
                ) : null}
                <span className="num text-xs text-white/70">
                  {(index ?? 0) + 1} / {photos.length}
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2"
                onClick={() => setIndex(null)}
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
