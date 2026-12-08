import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors `apps/web/src/app/portal/page.tsx` (Dashboard). */
export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading dashboard">
      {/* PortalPageHeader */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-8 w-36 rounded-md" />
      </div>

      {/* Main 2-column dashboard grid */}
      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-8">
          {/* Your public profile */}
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-36" />
            <Card>
              <CardContent className="flex flex-col gap-4 p-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 shrink-0 rounded-full" />
                  <div className="flex flex-col gap-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-52" />
                  </div>
                </div>
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      <Skeleton className="h-3 w-16" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  ))}
                </div>
                <Skeleton className="h-3 w-48" />
              </CardContent>
            </Card>
          </div>

          {/* Profile completeness */}
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-44" />
            <Card>
              <CardContent className="flex flex-col gap-3.5 p-5">
                <Skeleton className="h-2 w-full rounded-full" />
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Skeleton className="size-4 shrink-0 rounded-full" />
                      <Skeleton className="h-4 w-36" />
                    </div>
                  ))}
                </div>
                <Skeleton className="h-8 w-40 rounded-md" />
              </CardContent>
            </Card>
          </div>
        </div>

        {/* News & notices column */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3.5 w-10" />
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="bg-card flex gap-4 rounded-xl border p-4">
                <Skeleton className="h-12 w-12 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-4 w-11/12" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
