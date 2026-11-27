import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { PapersBrowser } from "@/features/papers/components/papers-browser";
import { listPaperYears, listPapers } from "@/features/papers/papers.repo";
import { listResearchAreas } from "@/features/research/research.repo";

export const metadata: Metadata = {
  title: "Publications",
  description:
    "Peer-reviewed journal articles, conference papers, theses and patents from the department.",
};
export const revalidate = 300;

export default async function PapersPage() {
  const [initialPage, years, areas] = await Promise.all([
    listPapers({ limit: DEFAULT_PAGE_SIZE }),
    listPaperYears(),
    listResearchAreas(),
  ]);
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Research output"
        title="Publications"
        description="Journal articles, conference papers, book chapters, theses and patents by our faculty and students."
      />
      <PapersBrowser initialPage={initialPage} years={years} areas={areas} />
    </Container>
  );
}
