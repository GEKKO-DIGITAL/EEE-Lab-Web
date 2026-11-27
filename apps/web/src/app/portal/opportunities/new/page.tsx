import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { OpportunityForm } from "@/features/opportunities/components/opportunity-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Post an opportunity" };

export default async function NewOpportunityPage() {
  await requirePermission("opportunities:post");
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/opportunities"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Opportunities
      </Link>
      <PortalPageHeader
        title="Post an opportunity"
        description="Share a role, internship or scholarship with students and alumni. The office checks postings before they go live."
      />
      <OpportunityForm />
    </div>
  );
}
