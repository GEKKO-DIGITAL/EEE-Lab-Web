import Link from "next/link";

import { PERSON_GENDER_LABEL, type PersonGender, type PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { PeopleUrlFilterControl } from "@/features/people/components/people-filter-control";
import { listMentors } from "@/features/people/people.repo";
import { flagOf } from "@/lib/country";

function byGradYearDesc(a: PersonPublic, b: PersonPublic) {
  const ay = a.graduationYear ?? -1;
  const by = b.graduationYear ?? -1;
  if (ay !== by) return by - ay;
  const batchCmp = (b.batch ?? "").localeCompare(a.batch ?? "", undefined, { numeric: true });
  if (batchCmp !== 0) return batchCmp;
  return a.fullName.localeCompare(b.fullName);
}

function mentorTopLine(p: PersonPublic) {
  return [p.graduationYear ? `Graduated ${p.graduationYear}` : null, p.currentPosition]
    .filter(Boolean)
    .join(" · ");
}

function mentorBottomLine(p: PersonPublic) {
  const country = p.country?.trim() || null;
  const flag = country ? flagOf(country) : "";
  return [p.currentOrganization, country ? `${flag ? `${flag} ` : ""}${country}` : null]
    .filter(Boolean)
    .join(" · ");
}

/** Senior alumni assigned as MRSL mentors, sorted newest graduate first with summary stats above. */
export async function LabMentors({ gender, country }: { gender?: string; country?: string }) {
  const all = await listMentors();
  const countryList = [
    ...new Set(all.map((m) => m.country?.trim()).filter((c): c is string => Boolean(c))),
  ].sort((a, b) => a.localeCompare(b));
  const activeGender = gender === "male" || gender === "female" ? (gender as PersonGender) : null;
  const activeCountry = country
    ? (countryList.find((c) => c.toLowerCase() === country.trim().toLowerCase()) ?? null)
    : null;

  const mentors = all
    .filter(
      (m) =>
        (!activeGender || m.gender === activeGender) &&
        (!activeCountry || (m.country?.trim().toLowerCase() ?? "") === activeCountry.toLowerCase()),
    )
    .sort(byGradYearDesc);

  const countriesCount = new Set(mentors.map((m) => m.country?.trim()).filter(Boolean)).size;
  const institutionsCount = new Set(
    mentors.map((m) => m.currentOrganization?.trim()).filter(Boolean),
  ).size;

  if (all.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No mentors listed yet. Admins can assign alumni as mentors from the People directory.
      </p>
    );
  }

  const hasFilters = Boolean(activeGender || activeCountry);
  const countryOptions = countryList.map((c) => {
    const f = flagOf(c);
    return { value: c, label: f ? `${f} ${c}` : c };
  });

  return (
    <div className="flex flex-col gap-8">
      <dl className="grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
        {[
          ["Mentors", mentors.length],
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
            ? `${mentors.length} ${mentors.length === 1 ? "mentor" : "mentors"}${
                activeCountry ? ` · ${activeCountry}` : ""
              }${activeGender ? ` · ${PERSON_GENDER_LABEL[activeGender]}` : ""}. `
            : null}
          Prefer a searchable list?{" "}
          <Link href="/people/mentors?view=search" className="text-primary font-medium underline">
            Open it here
          </Link>
          .
        </p>
        <PeopleUrlFilterControl
          basePath="/people/mentors"
          gender={activeGender ?? ""}
          batch=""
          batches={[]}
          country={activeCountry ?? ""}
          countries={countryOptions}
          align="end"
        />
      </div>

      {mentors.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No mentors match the selected filters.{" "}
          <Link
            href="/people/mentors"
            scroll={false}
            className="text-primary font-medium underline"
          >
            Clear filters
          </Link>
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mentors.map((p) => (
            <MemberTile
              key={p.id}
              person={p}
              meta={mentorTopLine(p)}
              subMeta={mentorBottomLine(p)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
