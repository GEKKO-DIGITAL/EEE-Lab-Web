import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { AchievementForm } from "@/features/achievements/components/achievement-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Add achievement" };

export default async function NewAchievementPage() {
  await requirePermission("achievements:manage");
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/achievements"
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Achievements
      </Link>
      <PortalPageHeader
        title="Add achievement"
        description="Record an award, grant, scholarship, competition win, or lab recognition."
      />
      <AchievementForm item={null} />
    </div>
  );
}
