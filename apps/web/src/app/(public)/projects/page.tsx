import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { ProjectsBrowser } from "@/features/projects/components/projects-browser";
import { listProjects } from "@/features/projects/projects.repo";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { listResearchAreas } from "@/features/research/research.repo";

export const metadata: Metadata = {
  title: "Student projects",
  description: "Theses, capstones and showcased projects reviewed by faculty.",
};
export const revalidate = 300;

export default async function ProjectsPage() {
  const [initialPage, areas] = await Promise.all([
    listProjects({ limit: DEFAULT_PAGE_SIZE }),
    listResearchAreas(),
  ]);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 8 }, (_, i) => thisYear - i);
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Student work"
        title="Projects and theses"
        description="Work built in our labs by undergraduates and graduate students, reviewed by faculty before it appears here."
      />
      <PrerenderedQueryList>
        <ProjectsBrowser initialPage={initialPage} areas={areas} years={years} />
      </PrerenderedQueryList>
    </Container>
  );
}
