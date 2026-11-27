import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { InvitesPanel } from "@/features/invites/components/invites-panel";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Invites" };

export default async function InvitesPage() {
  const viewer = await requirePermission("invites:create");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Staff invites"
        description="Teachers and administrators join by invitation. Links are single-use and expire after 7 days."
      />
      <InvitesPanel viewerRole={viewer.role} />
    </div>
  );
}
