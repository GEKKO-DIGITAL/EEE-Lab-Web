import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { personSubtitle } from "@/components/cards/person-card";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { getPersonById, toPublic } from "@/features/people/people.repo";
import { ProjectForm } from "@/features/projects/components/project-form";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors/app-error";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  const user = await requirePermission("projects:submit");
  const person = user.personId ? await getPersonById(user.personId) : null;
  if (!person) throw new AppError("pending-approval");
  const [me, areas] = await Promise.all([toPublic(person), listResearchAreas()]);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/projects"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My projects
      </Link>
      <PortalPageHeader
        title="New project"
        description="Saved as a private draft. Submit it for review when it's ready."
      />
      <ProjectForm
        project={null}
        self={{ id: me.id, name: me.fullName, sub: personSubtitle(me) }}
        initialStudents={[]}
        initialSupervisor={null}
        areas={areas}
      />
    </div>
  );
}
