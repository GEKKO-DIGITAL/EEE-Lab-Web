import { TableSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors `apps/web/src/app/portal/directory/page.tsx` (Member directory). */
export default function DirectoryLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading member directory">
      {/* PortalPageHeader */}
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      {/* Section tabs: Students / Alumni / Faculty */}
      <div className="flex gap-2 border-b pb-2.5">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-16" />
      </div>

      {/* Search + filter bar + view toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-64 max-w-full rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
        <Skeleton className="h-8 w-20 rounded-md" />
      </div>

      {/* Default 10-row directory table */}
      <TableSkeleton rows={10} cols={4} />
    </div>
  );
}
