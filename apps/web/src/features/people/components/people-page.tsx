import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import Link from "next/link";

import { isMember } from "@eee/rbac";

import { Container, PageHeader } from "@/components/shared/page-header";
import { getViewer } from "@/lib/auth/session";
import {
  listAlumniCountries,
  listBatches,
  listPeople,
  listStudentSupervisors,
  toPersonListItem,
} from "@/features/people/people.repo";
import { flagOf } from "@/lib/country";
import { cn } from "@/lib/utils";

import { PEOPLE_COPY, PEOPLE_SEGMENTS, type PeopleSegment } from "../params";
import { LabAlumni } from "./lab-alumni";
import { LabMentors } from "./lab-mentors";
import { LabStudents } from "./lab-students";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { PeopleDirectory } from "./people-directory";

export async function PeoplePage({
  segment,
  view,
  batch,
  gender,
  supervisor,
  country,
}: {
  segment: PeopleSegment;
  /** `search` switches the lab's grouped view (students, alumni) to the searchable directory. */
  view?: string;
  /** Grouped view: show one batch only. */
  batch?: string;
  /** Grouped view: Male / Female filter. */
  gender?: string;
  /** Students view: filter by supervisor key or ID. */
  supervisor?: string;
  /** Alumni / Mentors view: filter by country. */
  country?: string;
}) {
  const type = PEOPLE_SEGMENTS[segment];
  const isMentors = segment === "mentors";
  const isDirectoryView = view === "search" || view === "table" || view === "grid";
  const grouped = (segment === "students" || segment === "alumni" || isMentors) && !isDirectoryView;
  const viewer = grouped || type === "teacher" ? null : await getViewer();
  const [initialPage, batches, supervisors, countries] = grouped
    ? [{ items: [], nextCursor: null, hasMore: false } as never, [], [], []]
    : await Promise.all([
        listPeople({
          type,
          mentorOnly: isMentors,
          limit: DEFAULT_PAGE_SIZE,
          includeMembersOnly: isMember(viewer?.role),
        }),
        type === "teacher" || isMentors ? Promise.resolve([]) : listBatches(type),
        type === "student"
          ? listStudentSupervisors().then((rows) =>
              rows.map((s) => ({ value: s.value, label: s.label })),
            )
          : Promise.resolve([]),
        type === "alumni"
          ? listAlumniCountries({ mentorOnly: isMentors }).then((rows) =>
              rows.map((c) => {
                const f = flagOf(c);
                return { value: c, label: f ? `${f} ${c}` : c };
              }),
            )
          : Promise.resolve([]),
      ]);
  const copy = PEOPLE_COPY[segment];

  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      <nav
        aria-label="People sections"
        className="flex gap-1 overflow-x-auto border-b [scrollbar-width:none]"
      >
        {(Object.keys(PEOPLE_SEGMENTS) as PeopleSegment[]).map((s) => (
          <Link
            key={s}
            href={`/people/${s}`}
            aria-current={s === segment ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              s === segment
                ? "border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {PEOPLE_COPY[s].title}
          </Link>
        ))}
      </nav>
      {grouped ? (
        segment === "students" ? (
          <LabStudents batch={batch} gender={gender} supervisor={supervisor} />
        ) : segment === "mentors" ? (
          <LabMentors gender={gender} country={country} />
        ) : (
          <LabAlumni batch={batch} gender={gender} country={country} />
        )
      ) : (
        <PrerenderedQueryList>
          <PeopleDirectory
            type={type}
            mentorOnly={isMentors}
            initialPage={{ ...initialPage, items: initialPage.items.map(toPersonListItem) }}
            batches={batches}
            supervisors={supervisors}
            countries={countries}
          />
        </PrerenderedQueryList>
      )}
    </Container>
  );
}
