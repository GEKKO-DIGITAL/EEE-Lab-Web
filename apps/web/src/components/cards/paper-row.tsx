import Link from "next/link";
import { ArrowUpRight, FileText } from "lucide-react";

import { PAPER_TYPE_LABEL, type PaperPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { joinNames } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Index-style row: year | title + authors + venue | arrow. Same geometry as RowSkeleton. */
export function PaperRow({ paper, className }: { paper: PaperPublic; className?: string }) {
  return (
    <Link
      href={`/papers/${paper.id}`}
      className={cn(
        "reveal hover:bg-accent/40 group grid grid-cols-[64px_minmax(0,1fr)] gap-4 border-b py-4 transition-colors last:border-b-0 sm:grid-cols-[72px_minmax(0,1fr)_40px]",
        className,
      )}
    >
      <span className="num text-muted-foreground pt-0.5 text-sm tabular-nums">{paper.year}</span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-medium leading-snug">
          {paper.title}
        </span>
        <span className="text-muted-foreground truncate text-[13px]">
          {joinNames(paper.authorNames, 4)}
        </span>
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {paper.venue ? <span className="truncate italic">{paper.venue}</span> : null}
          <Badge
            variant="outline"
            className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
          >
            {PAPER_TYPE_LABEL[paper.type]}
          </Badge>
          {paper.hasPdf ? (
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3" /> PDF
            </span>
          ) : null}
        </span>
      </span>
      <span className="text-muted-foreground group-hover:text-primary hidden items-start justify-end pt-0.5 transition-transform group-hover:translate-x-0.5 sm:flex">
        <ArrowUpRight className="size-4" />
      </span>
    </Link>
  );
}
