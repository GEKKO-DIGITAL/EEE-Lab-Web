import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-4 w-24" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="bg-card flex flex-col gap-4 rounded-xl border p-6">
          <Skeleton className="h-7 w-2/3 max-w-full" />
          <Skeleton className="h-4 w-1/2 max-w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
        <div className="bg-card flex h-fit flex-col gap-4 rounded-xl border p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </div>
  );
}
