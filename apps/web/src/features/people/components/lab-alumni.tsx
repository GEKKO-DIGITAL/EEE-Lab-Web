import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { listAllAlumni } from "@/features/people/people.repo";

/** Alumni by destination country: shows where lab members go next. */
export async function LabAlumni() {
  const alumni = await listAllAlumni();
  const byCountry = new Map<string, PersonPublic[]>();
  for (const a of alumni) {
    const key = a.country?.trim() || "Elsewhere";
    byCountry.set(key, [...(byCountry.get(key) ?? []), a]);
  }
  const groups = [...byCountry.entries()].sort((a, b) => {
    if (a[0] === "Elsewhere") return 1;
    if (b[0] === "Elsewhere") return -1;
    return b[1].length - a[1].length || a[0].localeCompare(b[0]);
  });
  const countries = new Set(alumni.map((a) => a.country?.trim()).filter(Boolean)).size;
  const institutions = new Set(alumni.map((a) => a.currentOrganization?.trim()).filter(Boolean))
    .size;

  if (alumni.length === 0)
    return <p className="text-muted-foreground text-sm">No alumni listed yet.</p>;

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Alumni", alumni.length],
          ["Countries", countries],
          ["Institutions", institutions],
        ].map(([label, n]) => (
          <div key={label} className="bg-card min-w-0 rounded-lg border p-3 sm:p-4">
            <dd className="font-display text-2xl font-semibold leading-none sm:text-3xl">{n}</dd>
            <dt className="text-muted-foreground mt-1.5 truncate text-[11px] uppercase tracking-wide sm:text-xs sm:tracking-wider">
              {label}
            </dt>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground text-sm">
        Prefer a searchable list?{" "}
        <Link href="/people/alumni?view=search" className="text-primary font-medium underline">
          Open it here
        </Link>
        .
      </p>
      {groups.map(([country, people]) => (
        <section key={country} aria-labelledby={`c-${country}`} className="flex flex-col gap-4">
          <h2
            id={`c-${country}`}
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
