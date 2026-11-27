import { Container } from "@/components/shared/page-header";
import { PageHeaderSkeleton, PeopleGridSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <div className="flex gap-4 border-b pb-2.5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-10 w-full max-w-sm" />
      <PeopleGridSkeleton count={12} />
    </Container>
  );
}
