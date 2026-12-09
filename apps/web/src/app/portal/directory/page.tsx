import type { Metadata } from "next";
import Link from "next/link";

import { personType, type PersonType, DEFAULT_PAGE_SIZE } from "@eee/schemas";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { PeopleDirectory } from "@/features/people/components/people-directory";
import { listBatches, listPeople } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requirePermission } from "@/lib/auth/guards";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Directory" };

const TABS: { type: PersonType; label: string }[] = [
  { type: "student", label: "Students" },
  { type: "alumni", label: "Alumni" },
  { type: "teacher", label: "Supervisors" },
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
  const [initialPage, batches, areas] = await Promise.all([
    listPeople({ type, limit: DEFAULT_PAGE_SIZE, includeMembersOnly: true }),
    type === "teacher" ? Promise.resolve([]) : listBatches(type),
    listResearchAreas(),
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
        areas={type === "alumni" ? [] : areas}
      />
    </div>
  );
}
