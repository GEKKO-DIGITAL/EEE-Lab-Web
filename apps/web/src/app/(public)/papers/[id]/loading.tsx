import { Container } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14">
      <div className="flex flex-col gap-4 border-b pb-8">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-9 w-11/12 max-w-3xl" />
        <Skeleton className="h-4 w-2/3 max-w-xl" />
        <div className="flex flex-wrap gap-2 pt-2">
          <Skeleton className="h-9 w-28 rounded-md" />
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
        <div className="bg-card flex flex-col gap-4 self-start rounded-xl border p-5">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    </Container>
  );
}
