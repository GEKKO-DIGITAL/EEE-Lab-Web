import Link from "next/link";

import {
  PERSON_GENDER_LABEL,
  personGender,
  type PersonGender,
  type PersonPublic,
} from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { PersonPhoto } from "@/components/shared/person-photo";
import { listLabStudents, listLeadership } from "@/features/people/people.repo";

const SUPERVISORS: Record<string, { name: string; role: string }> = {
  dmzh: { name: "Dr. Md. Zahid Hasan", role: "Joint Director" },
  mrz: { name: "Md. Rasheduzzaman", role: "Joint Director" },
};

function byBatchThenName(a: PersonPublic, b: PersonPublic) {
  return (
    Number(b.batch ?? 0) - Number(a.batch ?? 0) ||
    (a.thesisTeam ?? 0) - (b.thesisTeam ?? 0) ||
    a.fullName.localeCompare(b.fullName)
  );
}

function meta(p: PersonPublic) {
  return [p.batch ? `Batch ${p.batch}` : null, p.thesisTeam ? `Team ${p.thesisTeam}` : null]
    .filter(Boolean)
    .join(" · ");
}

function studentsHref(batch: string | null, gender: PersonGender | null) {
  const params = new URLSearchParams();
  if (batch) params.set("batch", batch);
  if (gender) params.set("gender", gender);
  const qs = params.toString();
  return qs ? `/people/students?${qs}` : "/people/students";
}

/** Running students, grouped under their supervisor: the way a lab actually describes its people. */
export async function LabStudents({ batch, gender }: { batch?: string; gender?: string }) {
  const [all, directors] = await Promise.all([listLabStudents(), listLeadership("joint-director")]);
  const batches = [...new Set(all.map((s) => s.batch).filter(Boolean) as string[])].sort(
    (a, b) => Number(b) - Number(a),
  );
  const active = batch && batches.includes(batch) ? batch : null;
  const activeGender = gender === "male" || gender === "female" ? (gender as PersonGender) : null;
  const students = all.filter(
    (s) => (!active || s.batch === active) && (!activeGender || s.gender === activeGender),
  );
  const keyedGroups = Object.entries(SUPERVISORS).map(([key, s]) => {
    const supervisor = directors.find((d) => d.supervisorKey === key) ?? null;
    return {
      key,
      supervisor,
      title: s.name,
      sub: `Supervised by ${s.name}, ${s.role}`,
      people: students
        .filter(
          (p) =>
            p.supervisorKey === key ||
            (supervisor !== null && p.supervisorPersonId === supervisor.id),
        )
        .sort(byBatchThenName),
    };
  });
  const groupedIds = new Set(keyedGroups.flatMap((g) => g.people.map((p) => p.id)));
  const groups = [
    ...keyedGroups,
    {
      key: "other",
      supervisor: null,
      title: "Other members",
      sub: "",
      people: students.filter((p) => !groupedIds.has(p.id)).sort(byBatchThenName),
    },
  ].filter((g) => g.people.length > 0);

  const hasFilters = Boolean(active || activeGender);
  if (groups.length === 0 && !hasFilters)
    return <p className="text-muted-foreground text-sm">No students listed yet.</p>;

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-3">
        <nav aria-label="Filter by gender" className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground mr-1 text-xs font-semibold uppercase tracking-wider">
            Gender
          </span>
          {[null, ...personGender.options].map((g) => (
            <Link
              key={g ?? "all"}
              href={studentsHref(active, g)}
              scroll={false}
              aria-current={activeGender === g ? "page" : undefined}
              className={
                activeGender === g
                  ? "bg-primary text-primary-foreground rounded-full px-3 py-1 text-sm font-medium"
                  : "hover:bg-accent rounded-full border px-3 py-1 text-sm font-medium transition-colors"
              }
            >
              {g ? PERSON_GENDER_LABEL[g] : "All"}
            </Link>
          ))}
        </nav>
        {batches.length > 1 ? (
          <nav aria-label="Filter by batch" className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground mr-1 text-xs font-semibold uppercase tracking-wider">
              Batch
            </span>
            {[null, ...batches].map((b) => (
              <Link
                key={b ?? "all"}
                href={studentsHref(b, activeGender)}
                scroll={false}
                aria-current={active === b ? "page" : undefined}
                className={
                  active === b
                    ? "bg-primary text-primary-foreground num rounded-full px-3 py-1 text-sm font-medium"
                    : "num hover:bg-accent rounded-full border px-3 py-1 text-sm font-medium transition-colors"
                }
              >
                {b ?? "All"}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No students match the selected filters.{" "}
          <Link
            href="/people/students"
            scroll={false}
            className="text-primary font-medium underline"
          >
            Clear filters
          </Link>
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          {active || activeGender
            ? `${students.length} students${active ? ` in batch ${active}` : ""}${
                activeGender ? ` · ${PERSON_GENDER_LABEL[activeGender]}` : ""
              }.`
            : `${students.length} running students.`}{" "}
          Want to search by name or ID instead?{" "}
          <Link href="/people/students?view=search" className="text-primary font-medium underline">
            Open the searchable list
          </Link>
          .
        </p>
      )}
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`sup-${g.key}`} className="flex flex-col gap-4">
          <div className="flex items-center gap-4 border-b pb-3">
            {g.supervisor ? (
              <Link
                href={`/people/${g.supervisor.slug}`}
                className="relative block aspect-[4/5] w-14 shrink-0"
                aria-label={g.supervisor.fullName}
              >
                <PersonPhoto person={g.supervisor} fill rounded="rounded-lg" sizes="56px" />
              </Link>
            ) : null}
            <div className="flex flex-col gap-0.5">
              <h2 id={`sup-${g.key}`} className="font-display text-xl font-semibold">
                {g.title}
                <span className="num text-muted-foreground ml-2 text-sm font-normal">
                  {g.people.length}
                </span>
              </h2>
              {g.sub ? <p className="text-muted-foreground text-sm">{g.sub}</p> : null}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {g.people.map((p) => (
              <MemberTile key={p.id} person={p} meta={meta(p)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
