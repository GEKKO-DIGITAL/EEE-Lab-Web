import type { Metadata } from "next";
import Link from "next/link";

import { personType, type PersonType, DEFAULT_PAGE_SIZE } from "@eee/schemas";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { PeopleDirectory } from "@/features/people/components/people-directory";
import {
  listAlumniCountries,
  listBatches,
  listPeople,
  listStudentSupervisors,
} from "@/features/people/people.repo";
import { requirePermission } from "@/lib/auth/guards";
import { flagOf } from "@/lib/country";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Directory" };

const TABS: { type: PersonType; label: string }[] = [
  { type: "teacher", label: "Supervisors" },
  { type: "alumni", label: "Alumni" },
  { type: "student", label: "Students" },
];

export default async function DirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  await requirePermission("directory:view-members");
  const sp = await searchParams;
  const parsed = personType.safeParse(sp.type);
  const type: PersonType = parsed.success && parsed.data !== "staff" ? parsed.data : "student";
  const [initialPage, batches, supervisors, countries] = await Promise.all([
    listPeople({ type, limit: DEFAULT_PAGE_SIZE, includeMembersOnly: true }),
    type === "teacher" ? Promise.resolve([]) : listBatches(type),
    type === "student"
      ? listStudentSupervisors().then((rows) =>
          rows.map((s) => ({ value: s.value, label: s.label })),
        )
      : Promise.resolve([]),
    type === "alumni"
      ? listAlumniCountries().then((rows) =>
          rows.map((c) => {
            const f = flagOf(c);
            return { value: c, label: f ? `${f} ${c}` : c };
          }),
        )
      : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Member directory"
        description="Includes members-only profiles. Search by first name, last name, full name or student ID."
      />
      <nav aria-label="Directory sections" className="flex gap-1 border-b">
        {TABS.map((t) => (
          <Link
            key={t.type}
            href={`/portal/directory?type=${t.type}`}
            aria-current={t.type === type ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              t.type === type
                ? "border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <PeopleDirectory
        key={type}
        type={type}
        initialPage={initialPage}
        batches={batches}
        supervisors={supervisors}
        countries={countries}
      />
    </div>
  );
}
