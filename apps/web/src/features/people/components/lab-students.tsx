import Link from "next/link";

import { PERSON_GENDER_LABEL, type PersonGender, type PersonPublic } from "@eee/schemas";

import { MemberTile } from "@/components/cards/member-tile";
import { PeopleUrlFilterControl } from "@/features/people/components/people-filter-control";
import { ProspectiveStudentCallout } from "@/features/people/components/prospective-student-callout";
import { listLabStudents, listStudentSupervisors } from "@/features/people/people.repo";
import { resolveOnboarding } from "@/features/site/resources-defaults";
import { getSiteSettings } from "@/features/site/site.repo";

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

/** Running students displayed together in one list, filterable by supervisor, batch, and gender. */
export async function LabStudents({
  batch,
  gender,
  supervisor,
}: {
  batch?: string;
  gender?: string;
  supervisor?: string;
}) {
  const [all, supervisorEntries] = await Promise.all([listLabStudents(), listStudentSupervisors()]);
  const batches = [...new Set(all.map((s) => s.batch).filter(Boolean) as string[])].sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true }),
  );
  const activeBatch = batch && batches.includes(batch) ? batch : null;
  const activeGender = gender === "male" || gender === "female" ? (gender as PersonGender) : null;
  const activeSupervisor = supervisor
    ? (supervisorEntries.find(
        (s) =>
          s.value === supervisor || s.personId === supervisor || s.supervisorKey === supervisor,
      ) ?? null)
    : null;

  const students = all
    .filter((s) => {
      if (activeBatch && s.batch !== activeBatch) return false;
      if (activeGender && s.gender !== activeGender) return false;
      if (activeSupervisor) {
        const matchesKey =
          activeSupervisor.supervisorKey !== null &&
          s.supervisorKey === activeSupervisor.supervisorKey;
        const matchesId =
          activeSupervisor.personId !== null && s.supervisorPersonId === activeSupervisor.personId;
        if (!matchesKey && !matchesId) return false;
      }
      return true;
    })
    .sort(byBatchThenName);

  if (all.length === 0)
    return (
      <div className="flex flex-col gap-6">
        <p className="text-muted-foreground text-sm">No students listed yet.</p>
        <ProspectiveStudentCallout />
      </div>
    );

  // The callout can be switched off in Site settings; its jump link must go with it.
  const onboarding = resolveOnboarding(await getSiteSettings().catch(() => null));

  const hasFilters = Boolean(activeBatch || activeGender || activeSupervisor);
  const supervisorOptions = supervisorEntries.map((s) => ({ value: s.value, label: s.label }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-sm">
          {hasFilters
            ? `${students.length} ${students.length === 1 ? "student" : "students"}${
                activeSupervisor ? ` · ${activeSupervisor.label}` : ""
              }${activeBatch ? ` · Batch ${activeBatch}` : ""}${
                activeGender ? ` · ${PERSON_GENDER_LABEL[activeGender]}` : ""
              }.`
            : `${students.length} running students.`}{" "}
          Want to search by name or ID instead?{" "}
          <Link href="/people/students?view=search" className="text-primary font-medium underline">
            Open the searchable list
          </Link>
          .
          {onboarding.enabled ? (
            <>
              {" "}
              Prospective EEE student?{" "}
              <a href="#join-mrsl" className="text-primary font-medium underline">
                How to join a thesis team
              </a>
              .
            </>
          ) : null}
        </p>
        <PeopleUrlFilterControl
          basePath="/people/students"
          gender={activeGender ?? ""}
          batch={activeBatch ?? ""}
          batches={batches}
          supervisor={activeSupervisor?.value ?? ""}
          supervisors={supervisorOptions}
          align="end"
        />
      </div>

      {students.length === 0 ? (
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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {students.map((p) => (
            <MemberTile key={p.id} person={p} meta={meta(p)} />
          ))}
        </div>
      )}

      <ProspectiveStudentCallout />
    </div>
  );
}
