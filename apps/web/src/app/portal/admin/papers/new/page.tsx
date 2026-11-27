import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { PaperForm } from "@/features/papers/components/paper-form";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Add paper" };

export default async function AdminNewPaperPage() {
  await requirePermission("papers:edit-any");
  const areas = await listResearchAreas();
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Add paper"
        description="Record a publication on behalf of faculty or students."
      />
      <PaperForm paper={null} areas={areas} canPublish canFeature backHref="/portal/admin/papers" />
    </div>
  );
}
