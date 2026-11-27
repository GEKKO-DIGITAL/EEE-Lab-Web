import { Container } from "@/components/shared/page-header";
import { CardGridSkeleton, PageHeaderSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <CardGridSkeleton count={6} />
    </Container>
  );
}
