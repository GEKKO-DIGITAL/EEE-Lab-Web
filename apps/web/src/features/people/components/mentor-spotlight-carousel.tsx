"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, GraduationCap, UserRound } from "lucide-react";

import type { PersonPublic } from "@eee/schemas";

import {
  PersonCard,
  SPOTLIGHT_CARD_NAME,
  SPOTLIGHT_CARD_PHOTO,
  SPOTLIGHT_CARD_SUB,
  SPOTLIGHT_CARD_TEXT,
} from "@/components/cards/person-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const AUTO_SLIDE_MS = 3000;
const MAX_DOT_INDICATORS = 9;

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

/**
 * Card slots per view, chosen so each card stays roughly Advisory-portrait sized: three per
 * panel on desktop (three panels in a row), five / four on full-width tablet panels, three on
 * phones.
 */
function useVisibleSlots(): number {
  const [visible, setVisible] = useState(3);

  useEffect(() => {
    const lg = window.matchMedia("(min-width: 1024px)");
    const md = window.matchMedia("(min-width: 768px)");
    const sm = window.matchMedia("(min-width: 640px)");
    const update = () => setVisible(lg.matches ? 3 : md.matches ? 5 : sm.matches ? 4 : 3);
    update();
    lg.addEventListener("change", update);
    md.addEventListener("change", update);
    sm.addEventListener("change", update);
    return () => {
      lg.removeEventListener("change", update);
      md.removeEventListener("change", update);
      sm.removeEventListener("change", update);
    };
  }, []);

  return visible;
}

/**
 * Compact person cards (sized like the Advisory Board cards). Slides automatically when more
 * people are highlighted than fit in view; otherwise shows them statically, padding empty slots
 * with "Upcoming" placeholder cards.
 */
export function PeopleSpotlightCarousel({
  people,
  kind,
  intervalMs = AUTO_SLIDE_MS,
}: {
  people: PersonPublic[];
  kind: SpotlightKind;
  /** Autoplay interval; give each panel its own so they never flip together. */
  intervalMs?: number;
}) {
  const copy = SPOTLIGHT_COPY[kind];
  const visible = useVisibleSlots();
  const count = people.length;
  // Slide whenever there are more people than fit in view; otherwise show them (plus
  // "Upcoming" placeholders) statically.
  const shouldSlide = count > visible;
  const placeholderCount = Math.max(0, visible - count);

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
    const timer = window.setInterval(stepNext, intervalMs);
    return () => window.clearInterval(timer);
  }, [shouldSlide, paused, stepNext, intervalMs]);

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
      <div className="grid w-full grid-cols-3 gap-3 py-1 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-3">
        {people.map((person) => (
          <PersonCard key={person.id} person={person} variant="compact" className="min-w-0" />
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
      className="flex w-full flex-col gap-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="-mx-1.5 overflow-hidden py-1">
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
              <PersonCard person={person} variant="compact" className="min-w-0" />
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
        {/* Same dot indicator for Students, Alumni and Mentors; long lists show a sliding
            window of dots around the active slide instead of switching to a number. */}
        <div className="flex items-center gap-1" role="tablist" aria-label={copy.tablistLabel}>
          {dotWindow(count, activeDot).map((i) => (
            <button
              key={people[i]!.id}
              type="button"
              role="tab"
              aria-selected={activeDot === i}
              aria-label={`Go to ${people[i]!.fullName} (${i + 1} of ${count})`}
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
          aria-label={copy.nextLabel}
          onClick={stepNext}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

/** Indices of at most MAX_DOT_INDICATORS dots, kept centred on the active slide. */
function dotWindow(count: number, active: number): number[] {
  const size = Math.min(count, MAX_DOT_INDICATORS);
  const start = Math.min(Math.max(0, active - Math.floor(size / 2)), count - size);
  return Array.from({ length: size }, (_, k) => start + k);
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
      className="bg-card/60 border-border/80 flex h-full min-w-0 flex-col items-center overflow-hidden rounded-xl border border-dashed text-center"
    >
      <div
        className={cn(
          SPOTLIGHT_CARD_PHOTO,
          "bg-surface-2/60 border-border/60 flex items-center justify-center border-dashed",
        )}
      >
        <Icon className="text-muted-foreground/75 size-6" aria-hidden="true" />
      </div>
      <div className={SPOTLIGHT_CARD_TEXT}>
        <span className={cn(SPOTLIGHT_CARD_NAME, "text-muted-foreground")}>
          {copy.upcomingTitle}
        </span>
        <span className={cn(SPOTLIGHT_CARD_SUB, "w-full truncate opacity-80")}>
          To be announced
        </span>
      </div>
    </div>
  );
}
