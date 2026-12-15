import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { PapersBrowser } from "@/features/papers/components/papers-browser";
import { listPaperYears, listPapers } from "@/features/papers/papers.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Publications",
  description:
    "Peer-reviewed journal articles, conference papers, theses, and scholarly publications from the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/papers",
});
// Static and CDN-cached. `?author=` URLs are rewritten to /v/papers in next.config.ts.
export const revalidate = 3600;

export default async function PapersPage() {
  const [initialPage, years, areas] = await Promise.all([
    listPapers({ limit: DEFAULT_PAGE_SIZE, authorId: null, mrslOnly: true }),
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
      <PrerenderedQueryList>
        <PapersBrowser initialPage={initialPage} years={years} areas={areas} authorName={null} />
      </PrerenderedQueryList>
    </Container>
  );
}
