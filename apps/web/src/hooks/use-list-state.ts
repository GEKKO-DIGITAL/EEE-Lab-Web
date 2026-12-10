"use client";

import { useCallback } from "react";
import { parseAsInteger, parseAsStringEnum, useQueryState } from "nuqs";

import { DEFAULT_PAGE_SIZE, PAGE_SIZES, type PageSize } from "@eee/schemas";

const SIZE_OPTIONS = { history: "replace", shallow: true } as const;

/** Rows per page, kept in the URL (`?size=30`) so a view can be shared and survives reloads. */
export function usePageSize(): [PageSize, (size: PageSize) => void] {
  const [raw, setRaw] = useQueryState("size", parseAsInteger.withOptions(SIZE_OPTIONS));
  const size = (PAGE_SIZES as readonly number[]).includes(raw ?? -1)
    ? (raw as PageSize)
    : DEFAULT_PAGE_SIZE;
  const set = useCallback(
    (next: PageSize) => void setRaw(next === DEFAULT_PAGE_SIZE ? null : next),
    [setRaw],
  );
  return [size, set];
}

export type ViewMode = "table" | "grid";

/**
 * List display mode kept in the URL (`?view=table` or `?view=grid`).
 * Defaults to `"grid"` for card-grid pages; Table/List pages pass `"table"`.
 */
export function useViewMode(defaultView: ViewMode = "grid"): [ViewMode, (view: ViewMode) => void] {
  const [raw, setRaw] = useQueryState(
    "view",
    parseAsStringEnum<ViewMode>(["table", "grid"]).withOptions(SIZE_OPTIONS),
  );
  const set = useCallback(
    (next: ViewMode) => void setRaw(next === defaultView ? null : next),
    [defaultView, setRaw],
  );
  return [raw ?? defaultView, set];
}
