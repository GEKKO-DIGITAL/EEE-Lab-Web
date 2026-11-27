import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { PaperForm } from "@/features/papers/components/paper-form";
import { getPaper } from "@/features/papers/papers.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit paper" };

export default async function AdminEditPaperPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("papers:edit-any");
  const { id } = await params;
  const [paper, areas] = await Promise.all([getPaper(id), listResearchAreas()]);
  if (!paper) notFound();
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/papers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Papers
      </Link>
      <PortalPageHeader
        title="Edit paper"
        description={paper.title}
        action={
          paper.status === "published" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/papers/${paper.id}`} target="_blank">
                <ExternalLink className="size-4" /> View
              </Link>
            </Button>
          ) : undefined
        }
      />
      <PaperForm
        paper={paper}
        areas={areas}
        canPublish
        canFeature
        backHref="/portal/admin/papers"
      />
    </div>
  );
}
