import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Content-shaped skeletons. Each mirrors the exact height and grid of the
 * component it stands in for, so hydration never shifts layout.
 */

export function PersonCardSkeleton() {
  return (
    <div className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <Skeleton className="aspect-[4/5] w-full rounded-lg" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function PeopleGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {Array.from({ length: count }, (_, i) => (
        <PersonCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function RowSkeleton({ lines = 2 }: { lines?: number }) {
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 border-b py-4 last:border-b-0 sm:grid-cols-[72px_minmax(0,1fr)_40px]">
      <Skeleton className="h-4 w-10" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-11/12" />
        {lines > 1 ? <Skeleton className="h-3 w-2/3" /> : null}
      </div>
    </div>
  );
}

export function RowListSkeleton({ count = 8, lines = 2 }: { count?: number; lines?: number }) {
  return (
    <div className="bg-card rounded-xl border px-4">
      {Array.from({ length: count }, (_, i) => (
        <RowSkeleton key={i} lines={lines} />
      ))}
    </div>
  );
}

export function CardSkeleton({ aspect = "aspect-[16/9]" }: { aspect?: string }) {
  return (
    <div className="bg-card flex flex-col gap-3 overflow-hidden rounded-xl border">
      <Skeleton className={cn("w-full rounded-none", aspect)} />
      <div className="flex flex-col gap-2 p-4 pt-1">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-10/12" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  );
}

export function CardGridSkeleton({
  count = 6,
  cols = "sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4",
}: {
  count?: number;
  cols?: string;
}) {
  return (
    <div className={cn("grid grid-cols-1 gap-4", cols)}>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-9 w-72 max-w-full" />
      <Skeleton className="h-5 w-96 max-w-full" />
    </div>
  );
}

export function StatRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="bg-card flex flex-col gap-2 rounded-xl border px-4 py-3.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <div
        className="bg-muted/40 grid gap-4 border-b px-4 py-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}
      >
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className="h-3 w-16" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className="grid gap-4 border-b px-4 py-3.5 last:border-b-0"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}
        >
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton key={c} className={cn("h-4", c === 0 ? "w-11/12" : "w-2/3")} />
          ))}
        </div>
      ))}
    </div>
  );
}
