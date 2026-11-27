import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { OpportunitiesAdminTable } from "@/features/opportunities/components/opportunities-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Opportunities" };

export default async function AdminOpportunitiesPage() {
  await requirePermission("opportunities:moderate");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Opportunities"
        description="Postings from alumni and faculty wait here until approved. Members only see live postings."
      />
      <Suspense fallback={<TableSkeleton rows={8} cols={5} />}>
        <OpportunitiesAdminTable />
      </Suspense>
    </div>
  );
}
