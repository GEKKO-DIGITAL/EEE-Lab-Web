import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { listMentors } from "@/features/people/people.repo";

/** Senior alumni assigned as MRSL mentors, grouped by destination country like Alumni. */
export async function LabMentors() {
  const mentors = await listMentors();
  const byCountry = new Map<string, PersonPublic[]>();
  for (const m of mentors) {
    const key = m.country?.trim() || "Elsewhere";
    byCountry.set(key, [...(byCountry.get(key) ?? []), m]);
  }
  const groups = [...byCountry.entries()].sort((a, b) => {
    if (a[0] === "Elsewhere") return 1;
    if (b[0] === "Elsewhere") return -1;
    return b[1].length - a[1].length || a[0].localeCompare(b[0]);
  });
  const countries = new Set(mentors.map((m) => m.country?.trim()).filter(Boolean)).size;
  const institutions = new Set(mentors.map((m) => m.currentOrganization?.trim()).filter(Boolean))
    .size;

  if (mentors.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No mentors listed yet. Admins can assign alumni as mentors from the People directory.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid max-w-2xl grid-cols-3 gap-3">
        {[
          ["Mentors", mentors.length],
          ["Countries", countries],
          ["Institutions", institutions],
        ].map(([label, n]) => (
          <div key={label} className="bg-card rounded-lg border p-4">
            <dd className="font-display text-3xl font-semibold leading-none">{n}</dd>
            <dt className="text-muted-foreground mt-1.5 text-xs uppercase tracking-wider">
              {label}
            </dt>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground text-sm">
        Prefer a searchable list?{" "}
        <Link href="/people/mentors?view=search" className="text-primary font-medium underline">
          Open it here
        </Link>
        .
      </p>
      {groups.map(([country, people]) => (
        <section key={country} aria-labelledby={`m-${country}`} className="flex flex-col gap-4">
          <h2
            id={`m-${country}`}
            className="font-display flex items-baseline gap-2 border-b pb-3 text-xl font-semibold"
          >
            {country}
            <span className="num text-muted-foreground text-sm font-normal">{people.length}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => (
              <MemberTile
                key={p.id}
                person={p}
                meta={[p.currentOrganization, p.currentPosition].filter(Boolean).join(" · ")}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
