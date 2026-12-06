import type { Metadata } from "next";
import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { ProfileIcon, profileKindOf } from "@/components/eee/profile-icon";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listLeadership } from "@/features/people/people.repo";

export const metadata: Metadata = {
  title: "Leadership",
  description:
    "The Advisory Board and Joint Directors of the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
};
export const revalidate = 600;

function LeaderCard({ person, size }: { person: PersonPublic; size: "lg" | "md" }) {
  return (
    <Link
      href={`/people/${person.slug}`}
      className="bg-card hover:border-foreground/20 focus-visible:ring-ring group flex items-center gap-4 rounded-xl border p-4 transition-[box-shadow,border-color] duration-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 sm:p-5"
    >
      <div
        className={
          size === "lg" ? "relative size-20 shrink-0 sm:size-24" : "relative size-16 shrink-0"
        }
      >
        <ProfileIcon kind={profileKindOf(person.type)} fill />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-display text-[17px] font-semibold leading-snug">
          {person.fullName}
        </span>
        <span className="text-primary text-sm font-medium">{person.designation}</span>
        {person.headline ? (
          <span className="text-muted-foreground mt-1 text-[13px] leading-snug">
            {person.headline}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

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
      <div
        className={
          size === "lg" ? "grid gap-4 md:grid-cols-2" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        }
      >
        {people.map((p) => (
          <LeaderCard key={p.id} person={p} size={size} />
        ))}
      </div>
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
        note="University leadership advising the lab on strategy, resources and partnerships."
        people={board}
        size="md"
      />
      {directors.length === 0 && board.length === 0 ? (
        <p className="text-muted-foreground text-sm">Leadership profiles will appear here soon.</p>
      ) : null}
    </Container>
  );
}
