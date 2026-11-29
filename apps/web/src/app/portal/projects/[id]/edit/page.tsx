import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { personSubtitle } from "@/components/cards/person-card";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { getPeopleByIds, getPersonById, toPublic } from "@/features/people/people.repo";
import { ProjectForm } from "@/features/projects/components/project-form";
import { getProject } from "@/features/projects/projects.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";
import { resolveUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("projects:submit");
  const { id } = await params;
  const project = await getProject(id);
  if (!project || !user.personId || !project.studentIds.includes(user.personId)) notFound();
  if (project.status !== "draft" && project.status !== "changes_requested")
    redirect(`/portal/projects/${project.id}`);

  const [me, students, supervisor, areas, coverUrl] = await Promise.all([
    getPersonById(user.personId).then((p) => (p ? toPublic(p) : null)),
    getPeopleByIds(project.studentIds).then((ps) => Promise.all(ps.map(toPublic))),
    project.supervisorId
      ? getPersonById(project.supervisorId).then((p) => (p ? toPublic(p) : null))
      : null,
    listResearchAreas(),
    resolveUrl(project.coverPath),
  ]);
  if (!me) notFound();

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/portal/projects/${project.id}`}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Back to project
      </Link>
      <PortalPageHeader
        title="Edit project"
        description={
          project.status === "changes_requested"
            ? "Your supervisor asked for changes. Update and resubmit."
            : "Changes are saved to your private draft."
        }
      />
      <ProjectForm
        project={project}
        initialCoverUrl={coverUrl}
        self={{ id: me.id, name: me.fullName, sub: personSubtitle(me) }}
        initialStudents={project.studentIds.map((sid) => {
          const p = students.find((s) => s.id === sid);
          return p
            ? { id: p.id, name: p.fullName, sub: personSubtitle(p) }
            : {
                id: sid,
                name: project.students.find((s) => s.personId === sid)?.name ?? "Unknown",
              };
        })}
        initialSupervisor={
          supervisor
            ? { id: supervisor.id, name: supervisor.fullName, sub: supervisor.designation }
            : null
        }
        areas={areas}
      />
    </div>
  );
}
