import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { ResearchAdmin } from "@/features/research/components/research-admin";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Research areas" };

export default async function ResearchAreasAdminPage() {
  await requirePermission("research:manage");
  const areas = await listResearchAreas({ includeInactive: true });
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="Research areas"
        description="The taxonomy that organises faculty, papers and projects. Hidden areas stay attached to content but disappear from the public site."
      />
      <ResearchAdmin areas={areas} />
    </div>
  );
}
