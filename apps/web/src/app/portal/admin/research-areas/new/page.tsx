import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { ResearchAreaForm } from "@/features/research/components/research-area-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "New research area" };

export default async function NewResearchAreaPage() {
  await requirePermission("research:manage");
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/admin/research-areas"
        className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Research areas
      </Link>
      <PortalPageHeader
        title="New research area"
        description="Research areas appear on the public site and organize faculty, papers, and projects."
      />
      <ResearchAreaForm area={null} />
    </div>
  );
}
