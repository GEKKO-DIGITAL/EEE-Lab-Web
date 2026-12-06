import type { Metadata } from "next";
import type { PersonPublic } from "@eee/schemas";

import { LeaderCard } from "@/components/cards/leader-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listLeadership } from "@/features/people/people.repo";

export const metadata: Metadata = {
  title: "Leadership",
  description:
    "The Advisory Board and Joint Directors of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
};
export const revalidate = 600;

function Group({
  id,
  eyebrow,
  title,
  note,
  people,
  size,
}: {
  id: string;
  eyebrow: string;
  title: string;
  note: string;
  people: PersonPublic[];
  size: "lg" | "md";
}) {
  if (people.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="num text-muted-foreground text-xs font-semibold uppercase tracking-wider">
          {eyebrow}
        </span>
        <h2 id={id} className="font-display text-2xl font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-muted-foreground max-w-2xl text-sm">{note}</p>
      </div>
      {/* An ordered list: the order is the official protocol order (rank), shown as numbers. */}
      <ol
        className={
          size === "lg" ? "grid gap-4 md:grid-cols-2" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        }
      >
        {people.map((p, i) => (
          <li key={p.id}>
            <LeaderCard person={p} position={i + 1} size={size} />
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function LeadershipPage() {
  const [directors, board] = await Promise.all([
    listLeadership("joint-director"),
    listLeadership("advisory"),
  ]);

  return (
    <Container className="flex flex-col gap-14 py-10 sm:py-14">
      <PageHeader
        eyebrow="Materials Research and Simulation Lab"
        title="Leadership"
        description="The lab is guided by its Joint Directors and supported by an Advisory Board of university leadership."
      />
      <Group
        id="directors"
        eyebrow="Lab direction"
        title="Joint Directors"
        note="Day-to-day direction of the lab, thesis supervision and research planning."
        people={directors}
        size="lg"
      />
      <Group
        id="advisory"
        eyebrow="Governance"
        title="Advisory Board"
        note="University leadership advising the lab on strategy, resources and partnerships, listed in order of precedence."
        people={board}
        size="md"
      />
      {directors.length === 0 && board.length === 0 ? (
        <p className="text-muted-foreground text-sm">Leadership profiles will appear here soon.</p>
      ) : null}
    </Container>
  );
}
