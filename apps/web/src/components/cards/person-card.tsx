import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { ProfileIcon, type ProfileKind } from "@/components/eee/profile-icon";
import { cn } from "@/lib/utils";

export function personSubtitle(p: PersonPublic) {
  if (p.type === "teacher") return p.designation ?? "Faculty";
  if (p.type === "alumni")
    return (
      [p.currentPosition, p.currentOrganization].filter(Boolean).join(" · ") ||
      (p.batch ? `Batch ${p.batch}` : "Alumni")
    );
  return [p.batch ? `Batch ${p.batch}` : null, p.headline].filter(Boolean).join(" · ") || "Student";
}

export function PersonCard({ person, className }: { person: PersonPublic; className?: string }) {
  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 focus-visible:ring-ring group flex flex-col gap-3 rounded-xl border p-3 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 sm:p-4",
        className,
      )}
    >
      <div className="bg-surface-2 relative aspect-[4/5] w-full overflow-hidden rounded-lg">
        <PersonPhoto person={person} fill rounded="rounded-lg" sizes="240px" />
        {person.type === "teacher" && person.rank <= 6 ? (
          <span className="num bg-background/85 text-foreground absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur">
            Area head
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold leading-tight">{person.fullName}</span>
        <span className="text-muted-foreground truncate text-[13px]">{personSubtitle(person)}</span>
        {person.researchAreaNames[0] ? (
          <span className="text-muted-foreground/80 mt-1 truncate text-xs">
            {person.researchAreaNames[0]}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

export function PersonChip({
  name,
  slug,
  kind = "student",
  sub,
}: {
  name: string;
  slug?: string;
  kind?: ProfileKind;
  sub?: string | null;
}) {
  const inner = (
    <>
      <ProfileIcon kind={kind} size="sm" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{name}</span>
        {sub ? <span className="text-muted-foreground truncate text-xs">{sub}</span> : null}
      </span>
    </>
  );
  if (slug) {
    return (
      <Link
        href={`/people/${slug}`}
        className="hover:bg-accent/60 flex items-center gap-2.5 rounded-lg p-1"
      >
        {inner}
      </Link>
    );
  }
  return <span className="flex items-center gap-2.5 p-1">{inner}</span>;
}
