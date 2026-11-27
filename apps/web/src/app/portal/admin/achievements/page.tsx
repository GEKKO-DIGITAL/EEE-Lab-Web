import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { AchievementsAdmin } from "@/features/achievements/components/achievements-admin";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Achievements" };

export default async function AdminAchievementsPage() {
  await requirePermission("achievements:manage");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Achievements"
        description="Awards, grants, competition wins and recognitions."
      />
      <Suspense fallback={<TableSkeleton rows={8} cols={4} />}>
        <AchievementsAdmin />
      </Suspense>
    </div>
  );
}
