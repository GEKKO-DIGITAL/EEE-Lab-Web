import Link from "next/link";
import { Building2, Clock, MapPin } from "lucide-react";

import { OPPORTUNITY_KIND_LABEL, type OpportunityPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export function OpportunityCard({
  item,
  href,
  className,
}: {
  item: OpportunityPublic;
  href: string;
  className?: string;
}) {
  const deadlineSoon = item.deadline
    ? new Date(item.deadline).getTime() - Date.now() < 7 * 86_400_000
    : false;
  return (
    <Link
      href={href}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group flex flex-col gap-3 rounded-xl border p-4 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
          {OPPORTUNITY_KIND_LABEL[item.kind]}
        </Badge>
        <span className="num text-muted-foreground text-xs">{formatRelative(item.createdAt)}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="group-hover:text-primary text-balance text-[15px] font-semibold leading-snug">
          {item.title}
        </h3>
        <p className="text-muted-foreground inline-flex items-center gap-1.5 text-sm">
          <Building2 className="size-3.5" /> {item.organization}
        </p>
      </div>
      {item.summary ? (
        <p className="text-muted-foreground line-clamp-2 text-sm">{item.summary}</p>
      ) : null}
      <div className="text-muted-foreground mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5" /> {item.isRemote ? "Remote" : (item.location ?? "On site")}
        </span>
        {item.deadline ? (
          <span
            className={cn("num inline-flex items-center gap-1", deadlineSoon && "text-warning")}
          >
            <Clock className="size-3.5" /> Apply by {formatDate(item.deadline)}
          </span>
        ) : null}
      </div>
    </Link>
  );
}
