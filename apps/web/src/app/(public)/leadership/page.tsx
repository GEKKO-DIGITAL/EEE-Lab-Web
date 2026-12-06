import type { Metadata } from "next";

import { LeaderCard, LeaderMessages, LeadershipTiers } from "@/components/cards/leader-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listLeadership } from "@/features/people/people.repo";

export const metadata: Metadata = {
  title: "Leadership",
  description:
    "The Advisory Board and Joint Directors of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
};
export const revalidate = 600;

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

export default async function LeadershipPage() {
  const [directors, board] = await Promise.all([
    listLeadership("joint-director"),
    listLeadership("advisory"),
  ]);

  return (
    <Container className="flex flex-col gap-16 py-10 sm:py-14">
      <PageHeader
        eyebrow="Materials Research and Simulation Lab"
        title="Leadership"
        description="The lab works under the guidance of an Advisory Board of university leadership and is run by two Joint Directors."
      />
      {board.length > 0 ? (
        <section aria-labelledby="advisory" className="flex flex-col gap-6">
          <GroupHeader
            id="advisory"
            eyebrow="Governance"
            title="Advisory Board"
            note="University leadership advising the lab on strategy, resources and partnerships."
          />
          <LeadershipTiers board={board} />
        </section>
      ) : null}
      {directors.length > 0 ? (
        <section aria-labelledby="directors" className="flex flex-col gap-6">
          <GroupHeader
            id="directors"
            eyebrow="Lab direction"
            title="Joint Directors"
            note="Day-to-day direction of the lab, thesis supervision and research planning."
          />
          <ul className="mx-auto grid w-full max-w-4xl gap-4 md:grid-cols-2">
            {directors.map((p) => (
              <li key={p.id}>
                <LeaderCard person={p} size="lg" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <LeaderMessages people={[...board, ...directors]} />
      {directors.length === 0 && board.length === 0 ? (
        <p className="text-muted-foreground text-sm">Leadership profiles will appear here soon.</p>
      ) : null}
    </Container>
  );
}
