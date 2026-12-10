"use client";

import { useEffect, useMemo, useState } from "react";

import { DEFAULT_PAGE_SIZE, type PageSize } from "@eee/schemas";

/** Local pagination for editable profile tables (known total). */
export function useClientTablePage<T>(items: T[], initialSize: PageSize = DEFAULT_PAGE_SIZE) {
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState<PageSize>(initialSize);

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize) || 1);

  useEffect(() => {
    if (pageIndex > pageCount - 1) {
      setPageIndex(Math.max(0, pageCount - 1));
    }
  }, [pageIndex, pageCount]);

  const start = pageIndex * pageSize;
  const pageItems = useMemo(() => items.slice(start, start + pageSize), [items, start, pageSize]);

  const end = items.length === 0 ? 0 : Math.min(start + pageItems.length, items.length);
  const range = items.length === 0 ? "" : `${start + 1}\u2013${end} of ${items.length}`;

  return {
    pageIndex,
    pageSize,
    pageItems,
    start,
    range,
    hasPrev: pageIndex > 0,
    hasNext: pageIndex < pageCount - 1,
    setPageSize: (size: PageSize) => {
      setPageSize(size);
      setPageIndex(0);
    },
    goPrev: () => setPageIndex((p) => Math.max(0, p - 1)),
    goNext: () => setPageIndex((p) => Math.min(pageCount - 1, p + 1)),
    /** After appending, jump to the page that will contain the new last row. */
    goToLastOf: (total: number) => {
      if (total <= 0) {
        setPageIndex(0);
        return;
      }
      setPageIndex(Math.max(0, Math.ceil(total / pageSize) - 1));
    },
  };
}
