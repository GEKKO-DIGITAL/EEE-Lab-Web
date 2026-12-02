import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { GraduationQueue } from "@/features/graduation/components/graduation-queue";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Graduation requests" };

export default async function GraduationsAdminPage() {
  await requirePermission("registrations:review");

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Graduation requests"
        description="Review early Alumni upgrade requests and year-gap extensions. Graduating students without an extension transition automatically via the scheduled job."
      />
      <GraduationQueue />
    </div>
  );
}
