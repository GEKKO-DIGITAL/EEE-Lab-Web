import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { ActivityTable } from "@/features/audit/components/activity-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Activity log" };

export default async function ActivityPage() {
  await requirePermission("audit:view");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Activity log"
        description="Who changed what, and when. Entries are kept for one year."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={5} />}>
        <ActivityTable />
      </Suspense>
    </div>
  );
}
