import Link from "next/link";

import type { PersonPublic } from "@eee/schemas";

import { PersonPhoto } from "@/components/shared/person-photo";
import { cn } from "@/lib/utils";

/**
 * Compact row-style tile for dense member lists. Avatar is the profile icon today; once photos
 * are uploaded this is the single place to render them (`person.photoPath` → signed URL).
 */
export function MemberTile({
  person,
  meta,
  className,
}: {
  person: PersonPublic;
  /** Second line, e.g. "Batch 31 · Thesis team 16". */
  meta?: string | null;
  className?: string;
}) {
  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card hover:border-foreground/20 focus-visible:ring-ring ease-out-quart flex items-center gap-3 rounded-lg border p-3 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2",
        className,
      )}
    >
      <PersonPhoto person={person} size="md" sizes="40px" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold leading-tight">{person.fullName}</span>
        {meta ? <span className="text-muted-foreground truncate text-xs">{meta}</span> : null}
      </span>
    </Link>
  );
}
