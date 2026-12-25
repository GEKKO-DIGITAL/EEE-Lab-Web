import { Container } from "@/components/shared/page-header";
import { CardGridSkeleton, PageHeaderSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
      <CardGridSkeleton count={8} cols="sm:grid-cols-2 lg:grid-cols-4" />
      <CardGridSkeleton count={3} cols="md:grid-cols-3" />
    </Container>
  );
}
