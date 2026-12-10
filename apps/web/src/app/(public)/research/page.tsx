import type { Metadata } from "next";

import { ResearchCard } from "@/components/cards/research-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listResearchAreas } from "@/features/research/research.repo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Research Areas",
  description:
    "Core research themes at the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC — computational materials science, DFT, perovskites, and materials simulation.",
  path: "/research",
});
export const revalidate = 1800;

export default async function ResearchPage() {
  const areas = await listResearchAreas();
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Research"
        title="Research areas"
        description="Each group brings together faculty, students and alumni around a set of problems. Open an area to see its people, publications and student projects."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {areas.map((a) => (
          <ResearchCard key={a.id} area={a} />
        ))}
      </div>
    </Container>
  );
}
