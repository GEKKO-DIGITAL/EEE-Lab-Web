"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import type { PersonPublic } from "@eee/schemas";

import { PersonCard } from "@/components/cards/person-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AUTO_SLIDE_MS = 3000;

function useVisibleSlots(): number {
  const [visible, setVisible] = useState(3);

  useEffect(() => {
    const md = window.matchMedia("(min-width: 768px)");
    const sm = window.matchMedia("(min-width: 640px)");
    const update = () => setVisible(md.matches ? 3 : sm.matches ? 2 : 1);
    update();
    md.addEventListener("change", update);
    sm.addEventListener("change", update);
    return () => {
      md.removeEventListener("change", update);
      sm.removeEventListener("change", update);
    };
  }, []);

  return visible;
}

/**
 * Displays 3 mentor `PersonCard`s at a time on desktop (2 on small tablets, 1 on narrow mobile)
 * and slides one card after another through up to 5 highlighted mentors, using the same
 * centered arrow + dot controls as the Featured events carousel.
 */
export function MentorSpotlightCarousel({ mentors }: { mentors: PersonPublic[] }) {
  const visible = useVisibleSlots();
  const count = mentors.length;
  const shouldSlide = count > visible;

  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setAnimate(false);
    setIndex(0);
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [count, visible]);

  const stepNext = useCallback(() => {
    if (!shouldSlide) return;
    setAnimate(true);
    setIndex((prev) => (prev >= count ? 1 : prev + 1));
  }, [shouldSlide, count]);

  const stepPrev = useCallback(() => {
    if (!shouldSlide) return;
    if (index === 0) {
      setAnimate(false);
      setIndex(count);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnimate(true);
          setIndex(count - 1);
        });
      });
      return;
    }
    setAnimate(true);
    setIndex((prev) => Math.max(0, prev - 1));
  }, [shouldSlide, index, count]);

  useEffect(() => {
    if (!shouldSlide || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(stepNext, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [shouldSlide, paused, stepNext]);

  function handleTransitionEnd() {
    if (index >= count) {
      setAnimate(false);
      setIndex(0);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setAnimate(true));
      });
    }
  }

  if (!shouldSlide) {
    return (
      <div
        className={cn(
          "mx-auto grid w-full gap-3",
          count === 1
            ? "max-w-[238px] grid-cols-1"
            : count === 2
              ? "max-w-[238px] grid-cols-1 sm:max-w-[460px] sm:grid-cols-2"
              : "max-w-[238px] grid-cols-1 sm:max-w-[460px] sm:grid-cols-2 md:max-w-full md:grid-cols-3",
        )}
      >
        {mentors.map((mentor) => (
          <PersonCard key={mentor.id} person={mentor} className="min-w-0" />
        ))}
      </div>
    );
  }

  const extended = [...mentors, ...mentors.slice(0, visible)];
  const activeDot = ((index % count) + count) % count;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Highlighted mentors"
      className="mx-auto flex w-full max-w-[244px] flex-col gap-3 sm:max-w-[460px] md:max-w-full"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="w-full overflow-hidden py-1">
        <div
          className={cn("flex w-full", animate && "transition-transform duration-500 ease-out")}
          style={{ transform: `translateX(-${(index * 100) / visible}%)` }}
          onTransitionEnd={handleTransitionEnd}
        >
          {extended.map((mentor, i) => (
            <div
              key={`${mentor.id}-${i}`}
              className="min-w-0 shrink-0 grow-0 px-1.5"
              style={{ width: `${100 / visible}%`, flexBasis: `${100 / visible}%` }}
            >
              <PersonCard person={mentor} className="h-full min-w-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-h-8 items-center justify-center gap-2.5">
        <Button
          type="button"
          size="icon-xs"
          variant="outline"
          aria-label="Previous mentor"
          onClick={stepPrev}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <div
          className="flex items-center gap-1"
          role="tablist"
          aria-label="Mentor spotlight slides"
        >
          {mentors.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={activeDot === i}
              aria-label={`Go to ${m.fullName}`}
              onClick={() => {
                setAnimate(true);
                setIndex(i);
              }}
              className={cn(
                "size-1.5 rounded-full transition-[width,background-color]",
                activeDot === i
                  ? "bg-primary w-4"
                  : "bg-muted-foreground/35 hover:bg-muted-foreground/55",
              )}
            />
          ))}
        </div>
        <Button
          type="button"
          size="icon-xs"
          variant="outline"
          aria-label="Next mentor"
          onClick={stepNext}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
