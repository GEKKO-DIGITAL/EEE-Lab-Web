"use client";

import { cn } from "@/lib/utils";

export type Chip = { value: string; label: string; count?: number };

/** Single-select chip row (used with nuqs state). "All" = empty string. */
export function FilterChips({
  value,
  onChange,
  options,
  allLabel = "All",
  className,
  ariaLabel = "Filter",
}: {
  value: string;
  onChange: (v: string) => void;
  options: Chip[];
  allLabel?: string | null;
  className?: string;
  ariaLabel?: string;
}) {
  const all: Chip[] = allLabel ? [{ value: "", label: allLabel }, ...options] : options;
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 py-1", className)}
    >
      {all.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "press inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground/80 hover:border-foreground/30 hover:text-foreground",
            )}
          >
            {o.label}
            {typeof o.count === "number" ? (
              <span
                className={cn(
                  "num text-[11px]",
                  active ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
