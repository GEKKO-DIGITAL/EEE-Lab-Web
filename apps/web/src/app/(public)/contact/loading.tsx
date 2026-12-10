import { Container } from "@/components/shared/page-header";
import { PageHeaderSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container size="lg" className="flex flex-col gap-10 py-10 sm:py-14">
      <PageHeaderSkeleton />
      <div className="grid gap-10 lg:grid-cols-[320px_1fr]">
        <div className="bg-card flex flex-col gap-4 self-start rounded-xl border p-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <div className="bg-card flex flex-col gap-5 rounded-xl border p-6">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className={i === 3 ? "h-28 w-full" : "h-10 w-full"} />
            </div>
          ))}
          <Skeleton className="h-10 w-36" />
        </div>
      </div>
    </Container>
  );
}
