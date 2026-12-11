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
  subMeta,
  className,
}: {
  person: PersonPublic;
  /** Second line, e.g. "Batch 31 · Thesis team 16" or "Graduated 2026 · M.Sc.". */
  meta?: string | null;
  /** Optional third line, e.g. "Nanjing Tech University · China". */
  subMeta?: string | null;
  className?: string;
}) {
  return (
    <Link
      href={`/people/${person.slug}`}
      className={cn(
        "reveal glow-card bg-card hover:border-foreground/20 focus-visible:ring-ring ease-out-quart flex h-full min-w-0 items-center gap-3 overflow-hidden rounded-lg border p-3 transition-[translate,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2",
        className,
      )}
    >
      <PersonPhoto person={person} size="md" sizes="40px" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-semibold leading-tight">{person.fullName}</span>
        {meta ? (
          <span
            className="text-muted-foreground line-clamp-2 break-words text-xs leading-snug sm:line-clamp-none sm:truncate"
            title={meta}
          >
            {meta}
          </span>
        ) : null}
        {subMeta ? (
          <span
            className="text-muted-foreground/80 line-clamp-2 break-words text-xs leading-snug sm:line-clamp-none sm:truncate"
            title={subMeta}
          >
            {subMeta}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
