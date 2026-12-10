import { Container } from "@/components/shared/page-header";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="flex flex-col gap-10 py-10 sm:py-14">
      <Skeleton className="h-4 w-28" />
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="size-12 rounded-xl" />
          <Skeleton className="h-10 w-2/3 max-w-full" />
          <Skeleton className="h-5 w-3/4 max-w-full" />
          <Skeleton className="h-4 w-full max-w-2xl" />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-1">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="bg-card flex flex-col gap-2 rounded-xl border px-4 py-3.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-8 w-12" />
            </div>
          ))}
        </div>
      </div>
      <RowListSkeleton count={4} />
    </Container>
  );
}
