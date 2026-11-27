import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { PapersAdminTable } from "@/features/papers/components/papers-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Papers" };

export default async function AdminPapersPage() {
  await requirePermission("papers:edit-any");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Papers"
        description="Every publication, including faculty drafts. Click a row to edit."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={5} />}>
        <PapersAdminTable />
      </Suspense>
    </div>
  );
}
