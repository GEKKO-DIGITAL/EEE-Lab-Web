import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PortalSection } from "@/components/shared/portal-page";
import { ProjectReviewTimeline } from "@/features/projects/components/project-review-timeline";
import { ProjectStatusActions } from "@/features/projects/components/project-status-actions";
import { ProjectSummaryCard } from "@/features/projects/components/project-summary-card";
import { getProject, listReviewNotes } from "@/features/projects/projects.repo";
import { getResearchAreasByIds, toResearchPublic } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getProject(id);
  return { title: p?.title ?? "Project" };
}

export default async function MyProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("projects:submit");
  const { id } = await params;
  const project = await getProject(id);
  if (!project || !user.personId || !project.studentIds.includes(user.personId)) notFound();
  const [areas, notes] = await Promise.all([
    getResearchAreasByIds(project.researchAreaIds),
    listReviewNotes(project.id),
  ]);

  const blocker = !project.supervisorId
    ? "Add a supervisor before submitting."
    : !project.abstract || project.abstract.length < 50
      ? "Write an abstract (a few sentences) before submitting."
      : null;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/projects"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My projects
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <ProjectSummaryCard project={project} areas={areas.map(toResearchPublic)} />
        <aside className="flex flex-col gap-6">
          <PortalSection title="Status">
            <div className="bg-card flex flex-col gap-3 rounded-xl border p-4">
              <p className="text-sm">
                {project.status === "draft" &&
                  "Private draft. Only you and your teammates can see it."}
                {project.status === "submitted" &&
                  "Waiting for your supervisor's review. You'll see their notes here."}
                {project.status === "changes_requested" &&
                  "Your supervisor asked for changes. Edit and resubmit when ready."}
                {project.status === "approved" &&
                  "Approved — it will appear on the public site shortly."}
                {project.status === "published" && "Published on the department site."}
                {project.status === "rejected" &&
                  "Not accepted for publication. See the notes for reasons."}
              </p>
              <ProjectStatusActions
                id={project.id}
                status={project.status}
                canSubmit={blocker === null}
                blocker={blocker}
              />
            </div>
          </PortalSection>
          <PortalSection title="Review notes">
            <div className="bg-card rounded-xl border p-4">
              <ProjectReviewTimeline notes={notes} />
            </div>
          </PortalSection>
        </aside>
      </div>
    </div>
  );
}
