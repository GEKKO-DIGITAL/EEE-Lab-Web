import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";

import { ResearchCard } from "@/components/cards/research-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Container, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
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
      {areas.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="Research areas coming soon"
          description="Our research groups and lab themes are being published. Explore our latest peer-reviewed papers in the meantime."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/papers">Browse publications</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {areas.map((a) => (
            <ResearchCard key={a.id} area={a} />
          ))}
        </div>
      )}
    </Container>
  );
}
