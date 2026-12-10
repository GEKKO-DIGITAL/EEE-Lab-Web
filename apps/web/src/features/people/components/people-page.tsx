import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import Link from "next/link";

import { isMember } from "@eee/rbac";

import { Container, PageHeader } from "@/components/shared/page-header";
import { getViewer } from "@/lib/auth/session";
import { listBatches, listMentors, listPeople } from "@/features/people/people.repo";
import { cn } from "@/lib/utils";

import { PEOPLE_COPY, PEOPLE_SEGMENTS, type PeopleSegment } from "../params";
import { LabAlumni } from "./lab-alumni";
import { LabMentors } from "./lab-mentors";
import { LabStudents } from "./lab-students";
import { PeopleDirectory } from "./people-directory";

export async function PeoplePage({
  segment,
  view,
  batch,
  gender,
}: {
  segment: PeopleSegment;
  /** `search` switches the lab's grouped view (students, alumni) to the searchable directory. */
  view?: string;
  /** Students' grouped view: show one batch only. */
  batch?: string;
  /** Students' grouped view: Male / Female filter. */
  gender?: string;
}) {
  const type = PEOPLE_SEGMENTS[segment];
  const isMentors = segment === "mentors";
  const isDirectoryView = view === "search" || view === "table" || view === "grid";
  const grouped = (segment === "students" || segment === "alumni" || isMentors) && !isDirectoryView;
  const viewer = grouped || type === "teacher" ? null : await getViewer();
  const [initialPage, batches] = grouped
    ? [{ items: [], nextCursor: null, hasMore: false } as never, []]
    : await Promise.all([
        listPeople({
          type,
          mentorOnly: isMentors,
          limit: DEFAULT_PAGE_SIZE,
          includeMembersOnly: isMember(viewer?.role),
        }),
        type === "teacher"
          ? Promise.resolve([])
          : isMentors
            ? listMentors().then((mentors) =>
                [...new Set(mentors.map((m) => m.batch).filter(Boolean) as string[])].sort((a, b) =>
                  b.localeCompare(a, undefined, { numeric: true }),
                ),
              )
            : listBatches(type),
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
          <LabStudents batch={batch} gender={gender} />
        ) : segment === "mentors" ? (
          <LabMentors batch={batch} gender={gender} />
        ) : (
          <LabAlumni batch={batch} gender={gender} />
        )
      ) : (
        <PeopleDirectory
          type={type}
          mentorOnly={isMentors}
          initialPage={initialPage}
          batches={batches}
        />
      )}
    </Container>
  );
}
