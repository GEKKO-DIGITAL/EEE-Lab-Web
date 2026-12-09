import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { PaperForm } from "@/features/papers/components/paper-form";
import { getPaper } from "@/features/papers/papers.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Edit paper" };

export default async function PortalEditPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("papers:create");
  const { id } = await params;
  const paper = await getPaper(id);
  if (!paper) notFound();
  const mine =
    paper.createdBy === user.uid || (!!user.personId && paper.authorIds.includes(user.personId));
  if (!mine && !can(user.role, "papers:edit-any")) notFound();
  const areas = await listResearchAreas();
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/papers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My papers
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
        canPublish={can(user.role, "papers:publish")}
        canFeature={can(user.role, "papers:edit-any")}
        backHref="/portal/papers"
      />
    </div>
  );
}
