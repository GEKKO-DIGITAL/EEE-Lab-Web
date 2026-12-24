import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { LAB_ROLE_TIERS } from "@eee/schemas";

import { LabRoleTier } from "@/components/cards/lab-role-tier";
import { LeaderCard } from "@/components/cards/leader-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { listLabRoleHolders, listLeadership } from "@/features/people/people.repo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Board of Directors",
  description:
    "Board of Directors of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC: Joint Directors, Research Management & Coordination, and Research Personnel.",
  path: "/leadership/board-of-directors",
});
export const revalidate = 3600;

function GroupHeader({
  id,
  eyebrow,
  title,
  note,
}: {
  id: string;
  eyebrow: string;
  title: string;
  note: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <span className="num text-muted-foreground text-xs font-semibold uppercase tracking-wider">
        {eyebrow}
      </span>
      <h2 id={id} className="font-display text-2xl font-semibold tracking-tight">
        {title}
      </h2>
      <p className="text-muted-foreground max-w-2xl text-sm">{note}</p>
    </div>
  );
}

const TIER_NOTE: Record<(typeof LAB_ROLE_TIERS)[number]["key"], string> = {
  coordination:
    "Coordinators who run the lab's research programme, publications, partnerships, computing and training.",
  personnel:
    "Faculty, research associates and students carrying out the lab's research. Positions are assigned by the Joint Directors.",
};

export default async function BoardOfDirectorsPage() {
  const [directors, holders] = await Promise.all([
    listLeadership("joint-director"),
    listLabRoleHolders(),
  ]);

  return (
    <Container className="flex flex-col gap-16 py-10 sm:py-14">
      <PageHeader
        eyebrow="Materials Research and Simulation Lab"
        title="Board of Directors"
        description="MRSL is directed by two Joint Directors and runs its research through coordinators and research personnel."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/leadership/advisory-board">
              Advisory Board <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        }
      />
      <section aria-labelledby="directors" className="flex flex-col gap-6">
        <GroupHeader
          id="directors"
          eyebrow="Lab direction"
          title="Joint Directors"
          note="Two Joint Directors lead the lab: research planning, thesis supervision and day-to-day direction."
        />
        {directors.length > 0 ? (
          <ul className="grid w-full gap-4 md:grid-cols-2">
            {directors.map((p) => (
              <li key={p.id}>
                <LeaderCard person={p} size="lg" clampMessage />
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {LAB_ROLE_TIERS.map((tier, i) => (
        <section key={tier.key} aria-labelledby={tier.key} className="flex flex-col gap-6">
          <GroupHeader
            id={tier.key}
            eyebrow={i === 0 ? "Coordination" : "Research team"}
            title={tier.title}
            note={TIER_NOTE[tier.key]}
          />
          <LabRoleTier roles={tier.roles} holders={holders} />
        </section>
      ))}
    </Container>
  );
}
