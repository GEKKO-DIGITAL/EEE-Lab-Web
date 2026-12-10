import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-3/4 max-w-full" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="aspect-[16/9] w-full rounded-xl" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}
