import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { atLeast } from "@eee/rbac";

import { PersonChip, personSubtitle } from "@/components/cards/person-card";
import { PortalSection } from "@/components/shared/portal-page";
import { getPeopleByIds, toMember } from "@/features/people/people.repo";
import { ProjectReviewTimeline } from "@/features/projects/components/project-review-timeline";
import { ProjectSummaryCard } from "@/features/projects/components/project-summary-card";
import { ReviewForm } from "@/features/projects/components/review-form";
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
  return { title: p ? `Review · ${p.title}` : "Review" };
}

export default async function ReviewProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("projects:review");
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  if (!atLeast(user.role, "admin") && project.supervisorId !== user.personId) notFound();
  const [areas, notes, students] = await Promise.all([
    getResearchAreasByIds(project.researchAreaIds),
    listReviewNotes(project.id),
    getPeopleByIds(project.studentIds),
  ]);
  const team = await Promise.all(students.map(toMember));

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/teach/reviews"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Project reviews
      </Link>
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          <ProjectSummaryCard project={project} areas={areas.map(toResearchPublic)} />
          <PortalSection title="Team">
            <ul className="bg-card grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
              {team.map((s) => (
                <li key={s.id}>
                  <PersonChip
                    name={s.fullName}
                    slug={s.slug}
                    kind="student"
                    sub={[s.studentId, personSubtitle(s)].filter(Boolean).join(" · ")}
                  />
                </li>
              ))}
            </ul>
          </PortalSection>
        </div>
        <aside className="flex flex-col gap-6">
          {project.status === "submitted" ? (
            <PortalSection title="Your decision">
              <ReviewForm projectId={project.id} />
            </PortalSection>
          ) : null}
          <PortalSection title="Review history">
            <div className="bg-card rounded-xl border p-4">
              <ProjectReviewTimeline notes={notes} />
            </div>
          </PortalSection>
        </aside>
      </div>
    </div>
  );
}
