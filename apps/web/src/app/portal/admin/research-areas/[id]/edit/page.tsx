import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { ResearchAreaForm } from "@/features/research/components/research-area-form";
import { getResearchArea, toResearchPublicWithCover } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit research area" };

export default async function EditResearchAreaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("research:manage");
  const { id } = await params;
  const raw = await getResearchArea(id);
  if (!raw) notFound();
  const area = await toResearchPublicWithCover(raw);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/research-areas"
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Research areas
      </Link>
      <PortalPageHeader
        title={`Edit ${area.name}`}
        description="Update summary, description, cover artwork, icon, and visibility."
        action={
          area.active ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/research/${area.slug}`} target="_blank">
                <ExternalLink className="size-4" /> View public page
              </Link>
            </Button>
          ) : undefined
        }
      />
      <ResearchAreaForm area={area} />
    </div>
  );
}
