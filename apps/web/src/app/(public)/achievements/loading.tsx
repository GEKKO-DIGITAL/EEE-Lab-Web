import { Container } from "@/components/shared/page-header";
import { PageHeaderSkeleton, RowListSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container size="lg" className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <Skeleton className="h-9 w-full max-w-md" />
      <RowListSkeleton count={8} />
    </Container>
  );
}
