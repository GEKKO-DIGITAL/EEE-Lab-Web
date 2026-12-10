"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, SlidersHorizontal, X } from "lucide-react";

import { PERSON_GENDER_LABEL, personGender } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function PeopleFilterControl({
  gender,
  batch,
  batches,
  onGenderChange,
  onBatchChange,
  onClear,
  align = "end",
  className,
}: {
  gender: string;
  batch: string;
  batches: string[];
  onGenderChange: (gender: string) => void;
  onBatchChange: (batch: string) => void;
  onClear: () => void;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const showBatches = batches.length > 0;
  const activeGender =
    gender === "male" || gender === "female" ? PERSON_GENDER_LABEL[gender] : null;
  const activeBatch = showBatches && batch ? `Batch ${batch}` : null;
  const activeCount = (activeGender ? 1 : 0) + (activeBatch ? 1 : 0);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={activeCount > 0 ? `Filter (${activeCount} active)` : "Filter"}
            className={cn(
              "h-9 gap-2 px-3 text-sm font-medium",
              activeCount > 0 && "border-primary/60 bg-primary/10 text-foreground",
            )}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>Filter</span>
            {activeCount > 0 ? (
              <span className="num bg-primary text-primary-foreground inline-flex size-5 items-center justify-center rounded-full text-[11px] font-semibold">
                {activeCount}
              </span>
            ) : null}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align={align}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onWheel={(e) => e.stopPropagation()}
          className="flex w-72 flex-col gap-4 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Filter</span>
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={onClear}
                className="text-muted-foreground hover:text-foreground text-xs font-medium transition-colors"
              >
                Reset
              </button>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-muted-foreground text-xs font-medium">Gender</span>
            <div role="radiogroup" aria-label="Gender" className="grid grid-cols-3 gap-1.5">
              {(["", ...personGender.options] as const).map((option) => {
                const selected = gender === option;
                return (
                  <button
                    key={option || "all"}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onGenderChange(option)}
                    className={cn(
                      "press inline-flex h-8 items-center justify-center rounded-md border px-2 text-xs font-medium transition-colors",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background/60 text-foreground/80 hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {option ? PERSON_GENDER_LABEL[option] : "All"}
                  </button>
                );
              })}
            </div>
          </div>

          {showBatches ? (
            <div className="flex flex-col gap-2">
              <span className="text-muted-foreground text-xs font-medium">Batch</span>
              <div
                role="listbox"
                aria-label="Batch"
                tabIndex={0}
                data-lenis-prevent
                data-lenis-prevent-wheel
                data-lenis-prevent-touch
                onWheel={(e) => e.stopPropagation()}
                className="scrollbar-thin border-border bg-background/40 flex max-h-48 flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-md border p-1 focus:outline-none"
              >
                {(["", ...batches] as const).map((option) => {
                  const selected = batch === option;
                  return (
                    <button
                      key={option || "all"}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => onBatchChange(option)}
                      className={cn(
                        "num flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm transition-colors",
                        selected
                          ? "bg-primary/15 text-primary font-medium"
                          : "text-foreground/85 hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <span>{option ? `Batch ${option}` : "All batches"}</span>
                      {selected ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </PopoverContent>
      </Popover>

      {activeGender ? (
        <button
          type="button"
          onClick={() => onGenderChange("")}
          className="border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15 inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors"
          aria-label={`Remove gender filter: ${activeGender}`}
        >
          <span>{activeGender}</span>
          <X className="size-3 opacity-70" aria-hidden="true" />
        </button>
      ) : null}

      {activeBatch ? (
        <button
          type="button"
          onClick={() => onBatchChange("")}
          className="num border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15 inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors"
          aria-label={`Remove batch filter: ${activeBatch}`}
        >
          <span>{activeBatch}</span>
          <X className="size-3 opacity-70" aria-hidden="true" />
        </button>
      ) : null}

      {activeCount > 1 ? (
        <button
          type="button"
          onClick={onClear}
          className="text-muted-foreground hover:text-foreground px-1 text-xs font-medium transition-colors"
        >
          Clear all
        </button>
      ) : null}
    </div>
  );
}

/** URL-query wrapper for server-rendered people views (`/people/students`, `/people/alumni`, `/people/mentors`). */
export function PeopleUrlFilterControl({
  basePath,
  gender,
  batch,
  batches,
  align = "start",
  className,
}: {
  basePath: string;
  gender: string;
  batch: string;
  batches: string[];
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const router = useRouter();

  function navigate(nextBatch: string, nextGender: string) {
    const params = new URLSearchParams();
    if (nextBatch) params.set("batch", nextBatch);
    if (nextGender) params.set("gender", nextGender);
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  }

  return (
    <PeopleFilterControl
      gender={gender}
      batch={batch}
      batches={batches}
      onGenderChange={(nextGender) => navigate(batch, nextGender)}
      onBatchChange={(nextBatch) => navigate(nextBatch, gender)}
      onClear={() => navigate("", "")}
      align={align}
      className={className}
    />
  );
}
