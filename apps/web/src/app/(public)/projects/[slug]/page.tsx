import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getPeopleByIds, getPersonById, toPublic } from "@/features/people/people.repo";
import { ProjectDetail } from "@/features/projects/components/project-detail";
import { getProjectBySlug, toProjectPublic } from "@/features/projects/projects.repo";
import { getResearchAreasByIds, toResearchPublic } from "@/features/research/research.repo";

export const revalidate = 600;

// Rendered on first visit, then served from the ISR cache (no build-time Firestore reads).
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProjectBySlug(slug);
  if (!p || p.status !== "published") notFound();
  return { title: p.title, description: p.summary ?? p.abstract?.slice(0, 160) ?? undefined };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const raw = await getProjectBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  const [project, studentsRaw, supervisorRaw, areasRaw] = await Promise.all([
    toProjectPublic(raw),
    getPeopleByIds(raw.studentIds),
    raw.supervisorId ? getPersonById(raw.supervisorId) : null,
    getResearchAreasByIds(raw.researchAreaIds),
  ]);
  const students = await Promise.all(studentsRaw.map(toPublic));
  const supervisor = supervisorRaw ? await toPublic(supervisorRaw) : null;
  return (
    <ProjectDetail
      project={project}
      students={students}
      supervisor={supervisor}
      areas={areasRaw.map(toResearchPublic)}
      backHref="/projects"
      backLabel="Projects"
    />
  );
}
