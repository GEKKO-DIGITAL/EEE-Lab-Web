import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { listLabStudents } from "@/features/people/people.repo";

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

/** Running students, grouped under their supervisor: the way a lab actually describes its people. */
export async function LabStudents() {
  const students = await listLabStudents();
  const groups = [
    ...Object.entries(SUPERVISORS).map(([key, s]) => ({
      key,
      title: s.name,
      sub: `Supervised by ${s.name}, ${s.role}`,
      people: students.filter((p) => p.supervisorKey === key).sort(byBatchThenName),
    })),
    {
      key: "other",
      title: "Other members",
      sub: "",
      people: students.filter((p) => !p.supervisorKey || !(p.supervisorKey in SUPERVISORS)),
    },
  ].filter((g) => g.people.length > 0);

  if (groups.length === 0)
    return <p className="text-muted-foreground text-sm">No students listed yet.</p>;

  return (
    <div className="flex flex-col gap-12">
      <p className="text-muted-foreground text-sm">
        {students.length} running students. Want to search by name or ID instead?{" "}
        <Link href="/people/students?view=search" className="text-primary font-medium underline">
          Open the searchable list
        </Link>
        .
      </p>
      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`sup-${g.key}`} className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5 border-b pb-3">
            <h2 id={`sup-${g.key}`} className="font-display text-xl font-semibold">
              {g.title}
              <span className="num text-muted-foreground ml-2 text-sm font-normal">
                {g.people.length}
              </span>
            </h2>
            {g.sub ? <p className="text-muted-foreground text-sm">{g.sub}</p> : null}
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
