import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { Container, PageHeader } from "@/components/shared/page-header";
import { PapersBrowser } from "@/features/papers/components/papers-browser";
import { listPaperYears, listPapers } from "@/features/papers/papers.repo";
import { getPersonById } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Publications",
  description:
    "Peer-reviewed journal articles, conference papers, theses, and scholarly publications from the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/papers",
});
// Author-filtered view of /papers (?author=), reached only through the query rewrite in next.config.ts.
export const dynamic = "force-dynamic";

export default async function PapersPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string }>;
}) {
  const { author } = await searchParams;
  const authorId = typeof author === "string" && author ? author : null;
  const [initialPage, years, areas, authorPerson] = await Promise.all([
    listPapers({ limit: DEFAULT_PAGE_SIZE, authorId, mrslOnly: true }),
    listPaperYears(),
    listResearchAreas(),
    authorId ? getPersonById(authorId) : Promise.resolve(null),
  ]);
  const authorName =
    authorPerson && authorPerson.visibility !== "hidden" ? authorPerson.fullName : null;
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Research output"
        title="Publications"
        description="Journal articles, conference papers, book chapters, theses and patents by our faculty and students."
      />
      <PrerenderedQueryList>
        <PapersBrowser
          initialPage={initialPage}
          years={years}
          areas={areas}
          authorName={authorName}
        />
      </PrerenderedQueryList>
    </Container>
  );
}
