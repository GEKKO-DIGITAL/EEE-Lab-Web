import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { ProjectsAdminTable } from "@/features/projects/components/projects-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage() {
  await requirePermission("projects:delete");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Student projects"
        description="Everything students have submitted. Supervisors review; here you can feature, hide or remove."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={4} />}>
        <ProjectsAdminTable />
      </Suspense>
    </div>
  );
}
