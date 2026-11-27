import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { PeopleAdminTable } from "@/features/people/components/people-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "People" };

export default async function AdminPeoplePage() {
  await requirePermission("people:edit");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="People"
        description="The directory of students, alumni, faculty and staff. Search by name or student ID."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={6} />}>
        <PeopleAdminTable />
      </Suspense>
    </div>
  );
}
