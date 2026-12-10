"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, GraduationCap, UserRound } from "lucide-react";

import type { PersonPublic } from "@eee/schemas";

import { PersonCard } from "@/components/cards/person-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AUTO_SLIDE_MS = 3000;
const MIN_STATIC_SLOTS = 3;
const MAX_DOT_INDICATORS = 10;

export type SpotlightKind = "student" | "alumni" | "mentor";

const SPOTLIGHT_COPY: Record<
  SpotlightKind,
  {
    regionLabel: string;
    tablistLabel: string;
    prevLabel: string;
    nextLabel: string;
    upcomingTitle: string;
    upcomingSubtitle: string;
    upcomingAria: string;
  }
> = {
  student: {
    regionLabel: "Highlighted students",
    tablistLabel: "Student spotlight slides",
    prevLabel: "Previous student",
    nextLabel: "Next student",
    upcomingTitle: "Upcoming Student",
    upcomingSubtitle: "MRSL student researcher",
    upcomingAria: "Upcoming student slot",
  },
  alumni: {
    regionLabel: "Highlighted alumni",
    tablistLabel: "Alumni spotlight slides",
    prevLabel: "Previous alumnus",
    nextLabel: "Next alumnus",
    upcomingTitle: "Upcoming Alumni",
    upcomingSubtitle: "MRSL graduate",
    upcomingAria: "Upcoming alumni slot",
  },
  mentor: {
    regionLabel: "Highlighted mentors",
    tablistLabel: "Mentor spotlight slides",
    prevLabel: "Previous mentor",
    nextLabel: "Next mentor",
    upcomingTitle: "Upcoming Mentor",
    upcomingSubtitle: "Senior MRSL alumnus",
    upcomingAria: "Upcoming mentor slot",
  },
};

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
 * Displays up to 3 person cards statically when 0–3 people are highlighted (padding empty slots
 * with academic "Upcoming" placeholder cards when fewer than 3 exist), and activates the sliding
 * carousel only when 4 or more people are highlighted (no upper limit).
 */
export function PeopleSpotlightCarousel({
  people,
  kind,
}: {
  people: PersonPublic[];
  kind: SpotlightKind;
}) {
  const copy = SPOTLIGHT_COPY[kind];
  const visible = useVisibleSlots();
  const count = people.length;
  const shouldSlide = count > MIN_STATIC_SLOTS;
  const placeholderCount = Math.max(0, MIN_STATIC_SLOTS - count);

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
      <div className="mx-auto grid w-full max-w-[238px] grid-cols-1 gap-3 sm:max-w-[460px] sm:grid-cols-2 md:max-w-full md:grid-cols-3">
        {people.map((person) => (
          <PersonCard key={person.id} person={person} className="h-full min-w-0" />
        ))}
        {Array.from({ length: placeholderCount }, (_, i) => (
          <UpcomingSpotlightCard key={`upcoming-${kind}-${i}`} kind={kind} />
        ))}
      </div>
    );
  }

  const extended = [...people, ...people.slice(0, visible)];
  const activeDot = ((index % count) + count) % count;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={copy.regionLabel}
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
          {extended.map((person, i) => (
            <div
              key={`${person.id}-${i}`}
              className="min-w-0 shrink-0 grow-0 px-1.5"
              style={{ width: `${100 / visible}%`, flexBasis: `${100 / visible}%` }}
            >
              <PersonCard person={person} className="h-full min-w-0" />
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-h-8 items-center justify-center gap-2.5">
        <Button
          type="button"
          size="icon-xs"
          variant="outline"
          aria-label={copy.prevLabel}
          onClick={stepPrev}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        {count <= MAX_DOT_INDICATORS ? (
          <div className="flex items-center gap-1" role="tablist" aria-label={copy.tablistLabel}>
            {people.map((p, i) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={activeDot === i}
                aria-label={`Go to ${p.fullName}`}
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
        ) : (
          <span className="num text-muted-foreground min-w-[3.25rem] text-center text-xs font-medium">
            {activeDot + 1} / {count}
          </span>
        )}
        <Button
          type="button"
          size="icon-xs"
          variant="outline"
          aria-label={copy.nextLabel}
          onClick={stepNext}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function MentorSpotlightCarousel({ mentors }: { mentors: PersonPublic[] }) {
  return <PeopleSpotlightCarousel people={mentors} kind="mentor" />;
}

function UpcomingSpotlightCard({ kind }: { kind: SpotlightKind }) {
  const copy = SPOTLIGHT_COPY[kind];
  const Icon = kind === "student" ? UserRound : GraduationCap;

  return (
    <div
      aria-label={copy.upcomingAria}
      className="bg-card/60 border-border/80 flex h-full min-w-0 flex-col gap-3 rounded-xl border border-dashed p-3 sm:p-4"
    >
      <div className="bg-surface-2/60 border-border/60 relative flex aspect-[4/5] w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-lg border border-dashed px-4 text-center">
        <span className="bg-background/80 border-border/70 flex size-12 items-center justify-center rounded-full border">
          <Icon className="text-muted-foreground/75 size-6" aria-hidden="true" />
        </span>
        <span className="text-muted-foreground text-[10px] font-semibold uppercase tracking-wider">
          To Be Announced
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-muted-foreground truncate text-[15px] font-semibold leading-tight">
          {copy.upcomingTitle}
        </span>
        <span className="text-muted-foreground/80 truncate text-[13px]">
          {copy.upcomingSubtitle}
        </span>
      </div>
    </div>
  );
}
