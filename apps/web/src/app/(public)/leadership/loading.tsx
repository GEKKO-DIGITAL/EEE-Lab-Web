import { Container } from "@/components/shared/page-header";
import { PageHeaderSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the Leadership page: header, chairman card, two member rows, then position grids. */
export default function Loading() {
  return (
    <Container className="flex flex-col gap-16 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <div className="flex flex-col items-center gap-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-48 w-full max-w-3xl rounded-xl" />
        <div className="grid w-full gap-4 md:grid-cols-2">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    </Container>
  );
}
