import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { EventsAdminTable } from "@/features/events/components/events-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Events" };

export default async function AdminEventsPage() {
  await requirePermission("events:edit-any");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Events"
        description="All events across the department, newest first."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={5} />}>
        <EventsAdminTable />
      </Suspense>
    </div>
  );
}
