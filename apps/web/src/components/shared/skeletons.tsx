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
  const smCols =
    cols <= 2
      ? "sm:grid-cols-2"
      : cols === 3
        ? "sm:grid-cols-3"
        : cols === 4
          ? "sm:grid-cols-4"
          : cols === 5
            ? "sm:grid-cols-5"
            : "sm:grid-cols-6";
  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <div className={cn("bg-muted/40 grid grid-cols-2 gap-4 border-b px-4 py-3", smCols)}>
        {Array.from({ length: cols }, (_, i) => (
          <Skeleton key={i} className={cn("h-3 w-16 max-w-full", i >= 2 && "hidden sm:block")} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div
          key={r}
          className={cn("grid grid-cols-2 gap-4 border-b px-4 py-3.5 last:border-b-0", smCols)}
        >
          {Array.from({ length: cols }, (_, c) => (
            <Skeleton
              key={c}
              className={cn("h-4", c === 0 ? "w-11/12" : "w-2/3", c >= 2 && "hidden sm:block")}
            />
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

export function PortalFormPageSkeleton({ narrow = false }: { narrow?: boolean } = {}) {
  return (
    <div className={cn("flex w-full flex-col gap-6", narrow && "mx-auto max-w-3xl")}>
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

export function SectionHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-8 w-80 max-w-full" />
      <Skeleton className="h-4 w-[28rem] max-w-full" />
    </div>
  );
}

/** A light bar for the dark hero band, with a slow sweep instead of the default pulse. */
function HeroBar({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "hero-skeleton relative overflow-hidden rounded-md bg-white/10 motion-reduce:after:hidden",
        className,
      )}
    />
  );
}

/**
 * The home page while it streams in: the same blue hero band (so nothing jumps when the intro
 * hands over or the real hero replaces it), then the first sections as cards. Every block keeps
 * the size of what replaces it.
 */
export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading the home page">
      <section
        data-hero
        className="relative isolate overflow-hidden bg-[linear-gradient(135deg,#0a1f6b,#12308f_55%,#1d5fc0)] dark:bg-[linear-gradient(135deg,#050b22,#0a1a4f_55%,#11367a)]"
      >
        <Container className="relative grid items-end gap-12 py-20 sm:py-28 lg:grid-cols-[1.4fr_1fr] lg:py-32 2xl:py-40">
          <div className="flex max-w-3xl flex-col gap-6 2xl:max-w-4xl">
            <HeroBar className="h-3.5 w-56" />
            <div className="flex flex-col gap-3">
              <HeroBar className="h-10 w-full sm:h-12 lg:h-14" />
              <HeroBar className="h-10 w-2/3 sm:h-12 lg:h-14" />
            </div>
            <div className="flex flex-col gap-2">
              <HeroBar className="h-5 w-11/12" />
              <HeroBar className="h-5 w-3/4" />
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <HeroBar className="h-11 w-44 rounded-md" />
              <HeroBar className="h-11 w-36 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-px self-end overflow-hidden rounded-xl border border-white/20 bg-white/20 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col gap-3 bg-[#0a1f6b]/70 p-4 sm:p-5">
                <HeroBar className="h-8 w-12 sm:h-9" />
                <HeroBar className="h-2.5 w-16" />
              </div>
            ))}
          </div>
        </Container>
      </section>
      <Container className="flex flex-col gap-20 py-16 sm:gap-24 sm:py-20 2xl:gap-28 2xl:py-24">
        <div className="flex flex-col gap-8">
          <SectionHeaderSkeleton />
          <CardGridSkeleton count={4} cols="sm:grid-cols-2 lg:grid-cols-4" />
        </div>
        <div className="flex flex-col gap-8">
          <SectionHeaderSkeleton />
          <CardGridSkeleton count={3} cols="sm:grid-cols-2 lg:grid-cols-3" />
        </div>
        <div className="flex flex-col gap-8">
          <SectionHeaderSkeleton />
          <RowListSkeleton count={5} />
        </div>
      </Container>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Admin overview: three stat tiles, two side-by-side panels, then the activity list. */
export function AdminOverviewSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <PortalHeadSkeleton />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="bg-card flex flex-col gap-2 rounded-xl border px-4 py-3.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-14" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-40" />
            <RowListSkeleton count={4} lines={1} />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-5 w-36" />
        <RowListSkeleton count={5} lines={1} />
      </div>
    </div>
  );
}

/** Portal pages that list rows (inbox, queues): header then a card of rows. */
export function PortalRowsPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PortalHeadSkeleton />
      <RowListSkeleton count={8} />
    </div>
  );
}

/** Portal pages made of stacked panels (System). */
export function PortalPanelsPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <PortalHeadSkeleton />
      <StatRowSkeleton count={4} />
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="bg-card flex flex-col gap-3 rounded-xl border p-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-9 w-36" />
        </div>
      ))}
    </div>
  );
}

/** A person's profile: back link, 4:5 portrait beside name, facts and links, then the bio. */
export function ProfileSkeleton() {
  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      <Skeleton className="h-4 w-24" />
      <div className="grid gap-8 md:grid-cols-[200px_1fr] md:gap-12">
        <Skeleton className="aspect-[4/5] w-40 rounded-2xl md:w-full" />
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9 w-72 max-w-full" />
            <Skeleton className="h-5 w-56" />
          </div>
          <Skeleton className="h-4 w-full max-w-2xl" />
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-28 rounded-full" />
            ))}
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[200px_1fr] md:gap-12">
        <Skeleton className="h-4 w-20" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className={cn("h-4", i === 3 ? "w-3/5" : "w-full")} />
          ))}
        </div>
      </div>
    </Container>
  );
}

function MemberTileSkeleton() {
  return (
    <div className="bg-card flex items-center gap-3 rounded-xl border p-3">
      <Skeleton className="aspect-[4/5] w-10 shrink-0 rounded-md" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

/**
 * The People section: header, the Supervisors / Mentors / Alumni / Students tabs, then the body
 * each tab actually renders (a searchable table, supervisor groups, or country groups with stat
 * tiles).
 */
export function PeopleSectionSkeleton({
  variant,
}: {
  variant: "teachers" | "students" | "alumni";
}) {
  return (
    <Container className={PUBLIC_WRAP}>
      <PageHeaderSkeleton />
      <div className="flex gap-4 border-b pb-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-20" />
        ))}
      </div>
      {variant === "teachers" ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-full max-w-xs" />
          <TableSkeleton rows={4} cols={4} />
        </div>
      ) : (
        <div className="flex flex-col gap-10">
          {variant === "alumni" ? (
            <div className="grid max-w-2xl grid-cols-3 gap-3">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="bg-card flex flex-col gap-2 rounded-lg border p-4">
                  <Skeleton className="h-8 w-12 max-w-full" />
                  <Skeleton className="h-3 w-20 max-w-full" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-7 w-16 rounded-full" />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-7 w-14 rounded-full" />
                ))}
              </div>
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
          )}
          {Array.from({ length: 2 }, (_, g) => (
            <div key={g} className="flex flex-col gap-4">
              <div className="flex items-center gap-4 border-b pb-3">
                {variant === "students" ? (
                  <Skeleton className="aspect-[4/5] w-14 rounded-md" />
                ) : null}
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-6 w-56 max-w-full" />
                  {variant === "students" ? <Skeleton className="h-3 w-40 max-w-full" /> : null}
                </div>
              </div>
              <div
                className={cn(
                  "grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
                  variant !== "alumni" && "2xl:grid-cols-4",
                )}
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <MemberTileSkeleton key={i} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Container>
  );
}
