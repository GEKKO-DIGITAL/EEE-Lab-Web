"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, SlidersHorizontal, X } from "lucide-react";

import { PERSON_GENDER_LABEL, personGender } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type FilterOption = { value: string; label: string };

type DropdownKey = "gender" | "supervisor" | "country" | "batch";

function FilterDropdown({
  label,
  ariaLabel,
  value,
  allLabel,
  options,
  open,
  onToggle,
  onSelect,
  numeric,
}: {
  label: string;
  ariaLabel: string;
  value: string;
  allLabel: string;
  options: FilterOption[];
  open: boolean;
  onToggle: () => void;
  onSelect: (next: string) => void;
  numeric?: boolean;
}) {
  const selectedLabel = options.find((o) => o.value === value)?.label ?? allLabel;
  const allOptions: FilterOption[] = [{ value: "", label: allLabel }, ...options];

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-muted-foreground text-xs font-medium">{label}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={onToggle}
        className={cn(
          "border-input shadow-xs hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50 flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-transparent px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-[3px]",
          numeric && "num",
          value ? "text-foreground font-medium" : "text-muted-foreground",
        )}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={cn(
            "text-muted-foreground size-4 shrink-0 transition-transform duration-150",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={0}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onWheel={(e) => e.stopPropagation()}
          className="scrollbar-thin border-border bg-background/60 flex max-h-48 flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-md border p-1 focus:outline-none"
        >
          {allOptions.map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value || "__all__"}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => onSelect(option.value)}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm transition-colors",
                  numeric && "num",
                  selected
                    ? "bg-primary/15 text-primary font-medium"
                    : "text-foreground/85 hover:bg-accent hover:text-foreground",
                )}
              >
                <span className="truncate">{option.label}</span>
                {selected ? <Check className="size-3.5 shrink-0" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function PeopleFilterControl({
  gender,
  batch,
  batches,
  supervisor = "",
  supervisors = [],
  country = "",
  countries = [],
  onGenderChange,
  onBatchChange,
  onSupervisorChange,
  onCountryChange,
  onClear,
  align = "end",
  className,
}: {
  gender: string;
  batch: string;
  batches: string[];
  supervisor?: string;
  supervisors?: FilterOption[];
  country?: string;
  countries?: FilterOption[];
  onGenderChange: (gender: string) => void;
  onBatchChange: (batch: string) => void;
  onSupervisorChange?: (supervisor: string) => void;
  onCountryChange?: (country: string) => void;
  onClear: () => void;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownKey | null>(null);
  const showSupervisors = supervisors.length > 0 && Boolean(onSupervisorChange);
  const showCountries = countries.length > 0 && Boolean(onCountryChange);
  const showBatches = batches.length > 0;
  const activeGender =
    gender === "male" || gender === "female" ? PERSON_GENDER_LABEL[gender] : null;
  const activeSupervisor =
    showSupervisors && supervisor
      ? (supervisors.find((s) => s.value === supervisor)?.label ?? null)
      : null;
  const activeCountry =
    showCountries && country ? (countries.find((c) => c.value === country)?.label ?? null) : null;
  const activeBatch = showBatches && batch ? `Batch ${batch}` : null;
  const activeCount =
    (activeGender ? 1 : 0) +
    (activeSupervisor ? 1 : 0) +
    (activeCountry ? 1 : 0) +
    (activeBatch ? 1 : 0);

  const genderOptions: FilterOption[] = personGender.options.map((g) => ({
    value: g,
    label: PERSON_GENDER_LABEL[g],
  }));
  const batchOptions: FilterOption[] = batches.map((b) => ({
    value: b,
    label: `Batch ${b}`,
  }));

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setOpenMenu(null);
        }}
      >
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
          collisionPadding={12}
          data-lenis-prevent
          data-lenis-prevent-wheel
          data-lenis-prevent-touch
          onWheel={(e) => e.stopPropagation()}
          className="flex w-72 max-w-[calc(100vw-1.5rem)] flex-col gap-3.5 p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Filter</span>
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpenMenu(null);
                }}
                className="text-muted-foreground hover:text-foreground text-xs font-medium transition-colors"
              >
                Reset
              </button>
            ) : null}
          </div>

          <FilterDropdown
            label="Gender"
            ariaLabel="Gender"
            value={gender}
            allLabel="All genders"
            options={genderOptions}
            open={openMenu === "gender"}
            onToggle={() => setOpenMenu((cur) => (cur === "gender" ? null : "gender"))}
            onSelect={(next) => {
              onGenderChange(next);
              setOpenMenu(null);
            }}
          />

          {showSupervisors ? (
            <FilterDropdown
              label="Supervisor"
              ariaLabel="Supervisor"
              value={supervisor}
              allLabel="All supervisors"
              options={supervisors}
              open={openMenu === "supervisor"}
              onToggle={() => setOpenMenu((cur) => (cur === "supervisor" ? null : "supervisor"))}
              onSelect={(next) => {
                onSupervisorChange?.(next);
                setOpenMenu(null);
              }}
            />
          ) : null}

          {showCountries ? (
            <FilterDropdown
              label="Country"
              ariaLabel="Country"
              value={country}
              allLabel="All countries"
              options={countries}
              open={openMenu === "country"}
              onToggle={() => setOpenMenu((cur) => (cur === "country" ? null : "country"))}
              onSelect={(next) => {
                onCountryChange?.(next);
                setOpenMenu(null);
              }}
            />
          ) : null}

          {showBatches ? (
            <FilterDropdown
              label="Batch"
              ariaLabel="Batch"
              value={batch}
              allLabel="All batches"
              options={batchOptions}
              open={openMenu === "batch"}
              onToggle={() => setOpenMenu((cur) => (cur === "batch" ? null : "batch"))}
              onSelect={(next) => {
                onBatchChange(next);
                setOpenMenu(null);
              }}
              numeric
            />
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

      {activeSupervisor ? (
        <button
          type="button"
          onClick={() => onSupervisorChange?.("")}
          className="border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15 inline-flex h-8 max-w-[14rem] items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors"
          aria-label={`Remove supervisor filter: ${activeSupervisor}`}
        >
          <span className="truncate">{activeSupervisor}</span>
          <X className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </button>
      ) : null}

      {activeCountry ? (
        <button
          type="button"
          onClick={() => onCountryChange?.("")}
          className="border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15 inline-flex h-8 max-w-[14rem] items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors"
          aria-label={`Remove country filter: ${activeCountry}`}
        >
          <span className="truncate">{activeCountry}</span>
          <X className="size-3 shrink-0 opacity-70" aria-hidden="true" />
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
  supervisor = "",
  supervisors = [],
  country = "",
  countries = [],
  align = "start",
  className,
}: {
  basePath: string;
  gender: string;
  batch: string;
  batches: string[];
  supervisor?: string;
  supervisors?: FilterOption[];
  country?: string;
  countries?: FilterOption[];
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const router = useRouter();

  function navigate(
    nextBatch: string,
    nextGender: string,
    nextSupervisor: string,
    nextCountry: string,
  ) {
    const params = new URLSearchParams();
    if (nextBatch) params.set("batch", nextBatch);
    if (nextGender) params.set("gender", nextGender);
    if (nextSupervisor) params.set("supervisor", nextSupervisor);
    if (nextCountry) params.set("country", nextCountry);
    const qs = params.toString();
    router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  }

  return (
    <PeopleFilterControl
      gender={gender}
      batch={batch}
      batches={batches}
      supervisor={supervisor}
      supervisors={supervisors}
      country={country}
      countries={countries}
      onGenderChange={(nextGender) => navigate(batch, nextGender, supervisor, country)}
      onBatchChange={(nextBatch) => navigate(nextBatch, gender, supervisor, country)}
      onSupervisorChange={
        supervisors.length > 0
          ? (nextSupervisor) => navigate(batch, gender, nextSupervisor, country)
          : undefined
      }
      onCountryChange={
        countries.length > 0
          ? (nextCountry) => navigate(batch, gender, supervisor, nextCountry)
          : undefined
      }
      onClear={() => navigate("", "", "", "")}
      align={align}
      className={className}
    />
  );
}
