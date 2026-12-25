import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { LeadershipTiers } from "@/components/cards/leader-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { listLeadership } from "@/features/people/people.repo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Advisory Board",
  description:
    "Governance Advisory Board of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC: chaired by the Honourable Vice-Chancellor with university leadership members.",
  path: "/leadership/advisory-board",
});
export const revalidate = 3600;

export default async function AdvisoryBoardPage() {
  const board = await listLeadership("advisory");

  return (
    <Container className="flex flex-col gap-12 py-10 sm:py-14">
      <PageHeader
        eyebrow="Governance"
        title="Advisory Board"
        description="The Honourable Vice-Chancellor chairs the board; the Pro-Vice-Chancellor, Treasurer, CRP Director, Dean of FSE and Chairman of the Department of EEE are members."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/leadership/board-of-directors">
              Board of Directors <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        }
      />
      <section aria-label="Advisory Board members" className="flex flex-col gap-6">
        {board.length > 0 ? (
          <LeadershipTiers board={board} />
        ) : (
          <p className="text-muted-foreground text-center text-sm">
            Board profiles will appear here soon.
          </p>
        )}
      </section>
    </Container>
  );
}
