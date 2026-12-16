import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";

import { PAPER_TYPE_LABEL, type PaperPublic } from "@eee/schemas";

import { PaperAuthorList } from "@/components/cards/paper-author-list";
import { QuartileBadge } from "@/components/cards/quartile-badge";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Index-style row: year | title + clickable authors + venue | arrow. Same geometry as RowSkeleton. */
export function PaperRow({
  paper,
  highlightPersonId = null,
  highlightName = null,
  className,
}: {
  paper: PaperPublic;
  highlightPersonId?: string | null;
  highlightName?: string | null;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "reveal hover:bg-accent/40 group grid grid-cols-[64px_minmax(0,1fr)] gap-4 border-b py-4 transition-colors last:border-b-0 sm:grid-cols-[72px_minmax(0,1fr)_40px]",
        className,
      )}
    >
      <span className="num text-muted-foreground pt-0.5 text-sm tabular-nums">{paper.year}</span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Link
          href={`/papers/${paper.id}`}
          className="hover:text-primary group-hover:text-primary line-clamp-2 text-balance text-[15px] font-medium leading-snug transition-colors"
        >
          {paper.title}
        </Link>
        <PaperAuthorList
          authors={paper.authors}
          authorNames={paper.authorNames}
          maxVisible={highlightPersonId || highlightName ? undefined : 5}
          highlightPersonId={highlightPersonId}
          highlightName={highlightName}
          className="text-[13px]"
        />
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {paper.venue ? <span className="truncate italic">{paper.venue}</span> : null}
          <Badge
            variant="outline"
            className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
          >
            {PAPER_TYPE_LABEL[paper.type]}
          </Badge>
          <QuartileBadge quartile={paper.quartile} isiQuartile={paper.isiQuartile} />
          {paper.hasPdf ? (
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3" /> PDF
            </span>
          ) : null}
        </span>
      </div>
      <Link
        href={`/papers/${paper.id}`}
        aria-label={`Open ${paper.title}`}
        className="text-muted-foreground hover:text-primary group-hover:text-primary hidden items-start justify-end pt-0.5 transition-transform group-hover:translate-x-0.5 sm:flex"
      >
        <ArrowUpRight className="size-4" />
      </Link>
    </article>
  );
}
