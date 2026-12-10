import { PortalRowsPageSkeleton } from "@/components/shared/skeletons";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <PortalRowsPageSkeleton />
    </div>
  );
}
