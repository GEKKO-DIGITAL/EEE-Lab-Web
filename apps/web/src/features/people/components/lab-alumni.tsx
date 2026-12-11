import Link from "next/link";

import { PERSON_GENDER_LABEL, type PersonGender, type PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { PeopleUrlFilterControl } from "@/features/people/components/people-filter-control";
import { listAllAlumni } from "@/features/people/people.repo";
import { flagOf } from "@/lib/country";

function byGradYearDesc(a: PersonPublic, b: PersonPublic) {
  const ay = a.graduationYear ?? -1;
  const by = b.graduationYear ?? -1;
  if (ay !== by) return by - ay;
  const batchCmp = (b.batch ?? "").localeCompare(a.batch ?? "", undefined, { numeric: true });
  if (batchCmp !== 0) return batchCmp;
  return a.fullName.localeCompare(b.fullName);
}

function alumniTopLine(p: PersonPublic) {
  return [p.graduationYear ? `Graduated ${p.graduationYear}` : null, p.currentPosition]
    .filter(Boolean)
    .join(" · ");
}

function alumniBottomLine(p: PersonPublic) {
  const country = p.country?.trim() || null;
  const flag = country ? flagOf(country) : "";
  return [p.currentOrganization, country ? `${flag ? `${flag} ` : ""}${country}` : null]
    .filter(Boolean)
    .join(" · ");
}

/** Alumni sorted newest graduate first, with summary stats above and country/batch/gender filters. */
export async function LabAlumni({
  batch,
  gender,
  country,
}: {
  batch?: string;
  gender?: string;
  country?: string;
}) {
  const all = await listAllAlumni();
  const batches = [...new Set(all.map((a) => a.batch).filter(Boolean) as string[])].sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true }),
  );
  const countryList = [
    ...new Set(all.map((a) => a.country?.trim()).filter((c): c is string => Boolean(c))),
  ].sort((a, b) => a.localeCompare(b));
  const activeBatch = batch && batches.includes(batch) ? batch : null;
  const activeGender = gender === "male" || gender === "female" ? (gender as PersonGender) : null;
  const activeCountry = country
    ? (countryList.find((c) => c.toLowerCase() === country.trim().toLowerCase()) ?? null)
    : null;

  const alumni = all
    .filter(
      (a) =>
        (!activeBatch || a.batch === activeBatch) &&
        (!activeGender || a.gender === activeGender) &&
        (!activeCountry || (a.country?.trim().toLowerCase() ?? "") === activeCountry.toLowerCase()),
    )
    .sort(byGradYearDesc);

  const countriesCount = new Set(alumni.map((a) => a.country?.trim()).filter(Boolean)).size;
  const institutionsCount = new Set(
    alumni.map((a) => a.currentOrganization?.trim()).filter(Boolean),
  ).size;

  if (all.length === 0)
    return <p className="text-muted-foreground text-sm">No alumni listed yet.</p>;

  const hasFilters = Boolean(activeBatch || activeGender || activeCountry);
  const countryOptions = countryList.map((c) => {
    const f = flagOf(c);
    return { value: c, label: f ? `${f} ${c}` : c };
  });

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Alumni", alumni.length],
          ["Countries", countriesCount],
          ["Institutions", institutionsCount],
        ].map(([label, n]) => (
          <div key={label} className="bg-card min-w-0 rounded-lg border p-3 sm:p-4">
            <dd className="font-display text-2xl font-semibold leading-none sm:text-3xl">{n}</dd>
            <dt className="text-muted-foreground mt-1.5 truncate text-[11px] uppercase tracking-wide sm:text-xs sm:tracking-wider">
              {label}
            </dt>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-sm">
          {hasFilters
            ? `${alumni.length} alumni${activeCountry ? ` · ${activeCountry}` : ""}${
                activeBatch ? ` · Batch ${activeBatch}` : ""
              }${activeGender ? ` · ${PERSON_GENDER_LABEL[activeGender]}` : ""}. `
            : null}
          Prefer a searchable list?{" "}
          <Link href="/people/alumni?view=search" className="text-primary font-medium underline">
            Open it here
          </Link>
          .
        </p>
        <PeopleUrlFilterControl
          basePath="/people/alumni"
          gender={activeGender ?? ""}
          batch={activeBatch ?? ""}
          batches={batches}
          country={activeCountry ?? ""}
          countries={countryOptions}
          align="end"
        />
      </div>

      {alumni.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No alumni match the selected filters.{" "}
          <Link href="/people/alumni" scroll={false} className="text-primary font-medium underline">
            Clear filters
          </Link>
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {alumni.map((p) => (
            <MemberTile
              key={p.id}
              person={p}
              meta={alumniTopLine(p)}
              subMeta={alumniBottomLine(p)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
