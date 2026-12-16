import { Fragment } from "react";
import Link from "next/link";

import type { PaperAuthor } from "@eee/schemas";

import { matchesAuthorName } from "@/features/papers/doi-parser";
import { cn } from "@/lib/utils";

type AuthorDisplayItem = {
  key: string;
  name: string;
  personId?: string;
  slug?: string;
  corresponding?: boolean;
};

function toDisplayItems(
  authors: readonly PaperAuthor[] | undefined,
  authorNames?: readonly string[],
): AuthorDisplayItem[] {
  if (authors && authors.length > 0) {
    return authors
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((a, idx) => ({
        key: `${a.personId ?? a.name}-${idx}`,
        name: a.name,
        personId: a.personId,
        slug: a.slug,
        corresponding: a.corresponding,
      }));
  }
  return (authorNames ?? []).map((name, idx) => ({
    key: `${name}-${idx}`,
    name,
  }));
}

/**
 * Renders an ordered list of paper authors:
 * - Tagged MRSL members with a public slug link directly to `/people/{slug}` (0 extra reads).
 * - When `highlightPersonId` / `highlightName` is provided (on a member's profile), their name is
 *   highlighted in place and never hidden behind truncation — regardless of author position.
 */
export function PaperAuthorList({
  authors,
  authorNames,
  maxVisible,
  highlightPersonId = null,
  highlightName = null,
  className,
}: {
  authors?: readonly PaperAuthor[];
  authorNames?: readonly string[];
  maxVisible?: number;
  highlightPersonId?: string | null;
  highlightName?: string | null;
  className?: string;
}) {
  const items = toDisplayItems(authors, authorNames);
  if (items.length === 0) return null;

  const isHighlighted = (a: AuthorDisplayItem) => {
    if (highlightPersonId && a.personId) return a.personId === highlightPersonId;
    if (highlightName) return matchesAuthorName(a.name, highlightName);
    return false;
  };

  // On profile pages (when highlighting a specific person), show all authors cleanly wrapped so
  // their highlighted name is never cut off even if they are 5th, 6th, or 10th author.
  const limit =
    highlightPersonId || highlightName || !maxVisible ? items.length : Math.max(1, maxVisible);
  const visible = items.slice(0, limit);
  const remaining = items.length - visible.length;

  return (
    <span className={cn("text-muted-foreground leading-snug", className)}>
      {visible.map((a, idx) => {
        const highlighted = isHighlighted(a);
        return (
          <Fragment key={a.key}>
            {idx > 0 ? ", " : null}
            {highlighted ? (
              <strong className="font-semibold text-amber-700 dark:text-amber-400">
                {a.name}
                {a.corresponding ? "*" : ""}
              </strong>
            ) : a.slug ? (
              <Link
                href={`/people/${a.slug}`}
                data-no-row
                className="text-foreground/85 hover:text-primary font-medium underline-offset-2 transition-colors hover:underline"
              >
                {a.name}
                {a.corresponding ? "*" : ""}
              </Link>
            ) : (
              <span>
                {a.name}
                {a.corresponding ? "*" : ""}
              </span>
            )}
          </Fragment>
        );
      })}
      {remaining > 0 ? <span className="text-muted-foreground"> +{remaining} more</span> : null}
    </span>
  );
}
