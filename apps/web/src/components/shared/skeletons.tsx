import { Container } from "@/components/shared/page-header";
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

/* ------------------------------------------------------------------ *
 * Whole-route skeletons: what `loading.tsx` files render so every page
 * change shows the shape of the destination instantly.
 * ------------------------------------------------------------------ */

const PUBLIC_WRAP = "flex flex-col gap-8 py-10 sm:py-14";

export function PublicListSkeleton({
  variant = "cards",
  filters = true,
}: {
  variant?: "cards" | "rows" | "people";
  filters?: boolean;
}) {
  return (
    <Container className={PUBLIC_WRAP}>
      <PageHeaderSkeleton />
      {filters ? <Skeleton className="h-10 w-full max-w-md" /> : null}
      {variant === "people" ? (
        <PeopleGridSkeleton count={12} />
      ) : variant === "rows" ? (
        <RowListSkeleton count={10} />
      ) : (
        <CardGridSkeleton count={6} />
      )}
    </Container>
  );
}

function DetailBodySkeleton() {
  return (
    <>
      <Skeleton className="h-4 w-24" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-10 w-11/12" />
        <Skeleton className="h-5 w-2/3" />
      </div>
      <Skeleton className="aspect-[16/9] w-full rounded-2xl" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className={cn("h-4", i % 3 === 2 ? "w-3/5" : "w-full")} />
        ))}
      </div>
    </>
  );
}

export function PublicDetailSkeleton() {
  return (
    <Container size="md" className={PUBLIC_WRAP}>
      <DetailBodySkeleton />
    </Container>
  );
}

export function PortalDetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <DetailBodySkeleton />
    </div>
  );
}

export function PublicFormSkeleton() {
  return (
    <Container size="md" className={PUBLIC_WRAP}>
      <PageHeaderSkeleton />
      <div className="bg-card flex flex-col gap-5 rounded-xl border p-6">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className={cn("w-full", i === 3 ? "h-28" : "h-10")} />
          </div>
        ))}
        <Skeleton className="h-10 w-32" />
      </div>
    </Container>
  );
}

function PortalHeadSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

export function PortalListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PortalHeadSkeleton />
      <Skeleton className="h-9 w-full max-w-md" />
      <CardGridSkeleton count={6} />
    </div>
  );
}

export function PortalTablePageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PortalHeadSkeleton />
      <Skeleton className="h-9 w-full max-w-md" />
      <TableSkeleton rows={10} cols={4} />
    </div>
  );
}

export function PortalFormPageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalHeadSkeleton />
      {Array.from({ length: 2 }, (_, s) => (
        <div key={s} className="bg-card flex flex-col gap-5 rounded-xl border p-6">
          <Skeleton className="h-4 w-28" />
          {Array.from({ length: s === 0 ? 3 : 2 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className={cn("w-full", s === 0 && i === 2 ? "h-28" : "h-10")} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
