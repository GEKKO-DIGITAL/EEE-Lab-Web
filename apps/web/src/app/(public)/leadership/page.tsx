import type { Metadata } from "next";

import { LAB_ROLE_TIERS } from "@eee/schemas";

import { LabRoleTier } from "@/components/cards/lab-role-tier";
import { LeaderCard, LeadershipTiers } from "@/components/cards/leader-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listLabRoleHolders, listLeadership } from "@/features/people/people.repo";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Leadership",
  description:
    "Organizational structure of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC: Advisory Board, Joint Directors, Research Management & Coordination, and Research Personnel.",
  path: "/leadership",
});
export const revalidate = 1800;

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

export default async function LeadershipPage() {
  const [directors, board, holders] = await Promise.all([
    listLeadership("joint-director"),
    listLeadership("advisory"),
    listLabRoleHolders(),
  ]);

  return (
    <Container className="flex flex-col gap-16 py-10 sm:py-14">
      <PageHeader
        eyebrow="Materials Research and Simulation Lab"
        title="Organizational structure"
        description="MRSL works under an Advisory Board of university leadership, is directed by two Joint Directors, and runs its research through coordinators and research personnel."
      />
      <section aria-labelledby="advisory" className="flex flex-col gap-6">
        <GroupHeader
          id="advisory"
          eyebrow="Governance"
          title="Advisory Board"
          note="The Honourable Vice-Chancellor chairs the board; the Pro-Vice-Chancellor, Treasurer, CRP Director, Dean of FSE and Chairman of the Department of EEE are members."
        />
        {board.length > 0 ? (
          <LeadershipTiers board={board} />
        ) : (
          <p className="text-muted-foreground text-center text-sm">
            Board profiles will appear here soon.
          </p>
        )}
      </section>
      <section aria-labelledby="executive" className="flex flex-col gap-6">
        <GroupHeader
          id="executive"
          eyebrow="Lab direction"
          title="Executive Leadership"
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
