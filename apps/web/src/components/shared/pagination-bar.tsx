"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { PAGE_SIZES, type PageSize } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Rows-per-page picker with Previous / Next. Cursor pagination cannot know the
 * total, so it shows the rows on screen and the page number instead.
 */
export function PaginationBar({
  pageIndex,
  pageSize,
  range,
  hasPrev,
  hasNext,
  busy = false,
  onPrev,
  onNext,
  onPageSize,
  className,
}: {
  pageIndex: number;
  pageSize: PageSize;
  range: string;
  hasPrev: boolean;
  hasNext: boolean;
  busy?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onPageSize: (size: PageSize) => void;
  className?: string;
}) {
  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex flex-col-reverse items-center gap-3 sm:flex-row sm:justify-between",
        className,
      )}
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground" id="rows-per-page">
          Rows per page
        </span>
        <Select value={String(pageSize)} onValueChange={(v) => onPageSize(Number(v) as PageSize)}>
          <SelectTrigger className="num h-9 w-[4.5rem] sm:h-8" aria-labelledby="rows-per-page">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((n) => (
              <SelectItem key={n} value={String(n)} className="num">
                {n}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-3">
        <p className="num text-muted-foreground text-sm" aria-live="polite">
          {range ? `${range} \u00b7 ` : ""}Page {pageIndex + 1}
        </p>
        <div className="flex gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 sm:h-8"
            onClick={onPrev}
            disabled={!hasPrev || busy}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" /> <span className="hidden sm:inline">Previous</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 sm:h-8"
            onClick={onNext}
            disabled={!hasNext || busy}
            aria-label="Next page"
          >
            <span className="hidden sm:inline">Next</span> <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
