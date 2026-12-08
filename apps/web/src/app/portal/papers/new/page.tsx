import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { PaperForm } from "@/features/papers/components/paper-form";
import { getPersonById } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Add paper" };

export default async function PortalNewPaperPage() {
  const user = await requirePermission("papers:create");
  const [person, areas] = await Promise.all([
    user.personId ? getPersonById(user.personId) : null,
    listResearchAreas(),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/papers"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My papers
      </Link>
      <PortalPageHeader
        title="Add a paper"
        description={
          can(user.role, "papers:publish")
            ? "Publish straight away, or save a draft to finish later."
            : "Submit your paper for admin review, or save a draft to finish later."
        }
      />
      <PaperForm
        paper={null}
        areas={areas}
        self={person ? { id: person.id, name: person.fullName } : null}
        canPublish={can(user.role, "papers:publish")}
        canFeature={can(user.role, "papers:edit-any")}
        backHref="/portal/papers"
      />
    </div>
  );
}
