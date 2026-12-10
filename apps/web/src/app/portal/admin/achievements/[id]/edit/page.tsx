import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { getAchievement, toAchievementPublic } from "@/features/achievements/achievements.repo";
import { AchievementForm } from "@/features/achievements/components/achievement-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit achievement" };

export default async function EditAchievementPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("achievements:manage");
  const { id } = await params;
  const raw = await getAchievement(id);
  if (!raw) notFound();
  const item = toAchievementPublic(raw);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/achievements"
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Achievements
      </Link>
      <PortalPageHeader
        title="Edit achievement"
        description="Update title, category, recipients, summary, reference link, and visibility."
        action={
          item.status === "published" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/achievements#${item.id}`} target="_blank">
                <ExternalLink className="size-4" /> View on site
              </Link>
            </Button>
          ) : undefined
        }
      />
      <AchievementForm item={item} />
    </div>
  );
}
