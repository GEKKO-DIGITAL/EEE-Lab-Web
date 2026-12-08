import { TableSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors `apps/web/src/app/portal/news/page.tsx` (News & notices). */
export default function PortalNewsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading news and notices">
      {/* PortalPageHeader */}
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      {/* Search + category filter bar + view toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-64 max-w-full rounded-md" />
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
        </div>
        <Skeleton className="h-8 w-20 rounded-md" />
      </div>

      {/* Default 10-row news table */}
      <TableSkeleton rows={10} cols={4} />
    </div>
  );
}
