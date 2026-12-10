import { Container } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Container size="lg" className="flex flex-col gap-8 py-10 sm:py-14">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="aspect-[21/9] w-full rounded-2xl" />
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-10 w-3/4 max-w-full" />
          <Skeleton className="h-5 w-2/3 max-w-full" />
          <div className="mt-4 flex flex-col gap-3">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        </div>
        <div className="bg-card flex h-fit flex-col gap-4 rounded-xl border p-5">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </div>
    </Container>
  );
}
