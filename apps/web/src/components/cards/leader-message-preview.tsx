"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";

import type { PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { blockClickThrough } from "@/lib/ui/block-click-through";
import { cn } from "@/lib/utils";

function looksTruncated(message: string, maxLines: number): boolean {
  const lines = message.trim().split(/\r?\n/);
  if (lines.length > maxLines) return true;
  return message.trim().length > maxLines * 55;
}

export function LeaderMessagePreview({
  person,
  seat,
  size,
}: {
  /** Only the fields the dialog shows; keeps full profiles out of the client payload. */
  person: Pick<PersonPublic, "message" | "fullName" | "designation" | "staffId" | "slug">;
  seat?: string;
  size: "xl" | "lg" | "md";
}) {
  const message = person.message?.trim() ?? "";
  const maxLines = size === "xl" ? 5 : 4;
  const textRef = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflowing, setOverflowing] = useState(() => looksTruncated(message, maxLines));

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const measure = () => {
      setOverflowing(el.scrollHeight > el.clientHeight + 2);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [message, maxLines]);

  if (!message) return null;

  return (
    <div className="mt-1.5 flex w-full flex-col items-start gap-1.5">
      <blockquote
        className={cn(
          "text-foreground/85 border-primary/30 relative w-full border-l-2 pl-3 text-left text-[13.5px] italic leading-relaxed",
          size === "xl" && "sm:text-[14.5px]",
        )}
      >
        <Quote
          className="text-primary/35 absolute -left-2 -top-2 size-3.5 bg-[var(--card)] not-italic"
          aria-hidden="true"
        />
        <p
          ref={textRef}
          className={cn(
            "whitespace-pre-line break-words",
            size === "xl" ? "line-clamp-5" : "line-clamp-4",
          )}
        >
          {message}
        </p>
      </blockquote>
      {overflowing ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-primary relative z-20 inline-flex items-center gap-1 pl-3.5 text-xs font-medium underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          Read full message
        </button>
      ) : null}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) blockClickThrough();
          setOpen(next);
        }}
      >
        <DialogContent
          className="flex max-h-[min(85vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
          onCloseAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={() => blockClickThrough()}
          onWheel={(e) => e.stopPropagation()}
        >
          <DialogHeader className="shrink-0 space-y-0 border-b px-6 py-4 text-left">
            <div className="flex items-start gap-3.5 pr-6">
              <div className="relative aspect-[4/5] w-14 shrink-0">
                <PersonPhoto
                  person={person}
                  fill
                  rounded="rounded-lg"
                  sizes="56px"
                  className="ring-border ring-1"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                {seat ? (
                  <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wider">
                    {seat}
                  </span>
                ) : null}
                <DialogTitle className="font-display text-xl leading-snug">
                  {person.fullName}
                </DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  {person.designation ? <span>{person.designation}</span> : null}
                  {person.staffId ? (
                    <span className="num text-muted-foreground">ID-{person.staffId}</span>
                  ) : null}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
            <blockquote className="text-foreground/90 border-primary/35 whitespace-pre-line break-words border-l-2 pl-4 text-sm italic leading-relaxed">
              {message}
            </blockquote>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t px-6 py-4 sm:justify-between">
            <DialogClose asChild>
              <Button variant="outline" size="sm">
                Close
              </Button>
            </DialogClose>
            <Button size="sm" asChild>
              <Link
                href={`/people/${person.slug}`}
                onClick={() => {
                  blockClickThrough();
                  setOpen(false);
                }}
              >
                View full profile
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
