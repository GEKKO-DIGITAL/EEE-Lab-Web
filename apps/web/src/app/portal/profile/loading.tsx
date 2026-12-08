import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors `apps/web/src/app/portal/profile/page.tsx` (My profile). */
export default function ProfileLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading profile">
      {/* PortalPageHeader */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-8 w-36 rounded-md" />
      </div>

      {/* Identity summary strip */}
      <div className="bg-card flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
        <div className="flex flex-wrap gap-6">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-3.5 w-24" />
          ))}
        </div>
      </div>

      <Skeleton className="h-3.5 w-96 max-w-full" />

      {/* About you fieldset */}
      <div className="bg-card grid gap-5 rounded-xl border p-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-40" />
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-14" />
            <Skeleton className="h-32 w-full rounded-md" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
        </div>
      </div>

      {/* Links fieldset */}
      <div className="bg-card grid gap-5 rounded-xl border p-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-3 w-36" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* Private contact fieldset */}
      <div className="bg-card grid gap-5 rounded-xl border p-5 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-48" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* Sticky save bar */}
      <div className="flex justify-end border-t py-3">
        <Skeleton className="h-9 w-32 rounded-md" />
      </div>
    </div>
  );
}
