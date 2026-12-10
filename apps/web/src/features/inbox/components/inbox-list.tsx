"use client";

import { useMemo } from "react";
import Link from "next/link";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { Inbox, Mail, MailOpen } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { FilterChips } from "@/components/shared/filter-chips";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { usePageSize } from "@/hooks/use-list-state";
import { usePager } from "@/hooks/use-pager";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import { cn } from "@/lib/utils";
import type { InboxRow } from "@/app/api/admin/inbox/route";

const FILTERS = ["inbox", "unread", "archived"] as const;

export function InboxList() {
  const [filter, setFilter] = useQueryState(
    "filter",
    parseAsStringEnum([...FILTERS]).withDefault("inbox"),
  );
  const [pageSize, setPageSize] = usePageSize();
  const params = useMemo(() => ({ filter }), [filter]);
  const pager = usePager<InboxRow>({
    queryKey: keys.admin.inbox(params),
    path: "/api/admin/inbox",
    params,
    pageSize,
  });
  const rows = pager.items;

  return (
    <div className="flex flex-col gap-4">
      <FilterChips
        value={filter}
        onChange={(v) => void setFilter(v as (typeof FILTERS)[number])}
        options={[
          { value: "inbox", label: "Inbox" },
          { value: "unread", label: "Unread" },
          { value: "archived", label: "Archived" },
        ]}
        allLabel={null}
      />
      {pager.isPending || (pager.isPlaceholderData && rows.length === 0) ? (
        <RowListSkeleton count={6} />
      ) : rows.length === 0 && !pager.hasPrev ? (
        <EmptyState
          icon={Inbox}
          title={
            filter === "archived"
              ? "Nothing archived"
              : filter === "unread"
                ? "All caught up"
                : "Inbox is empty"
          }
          description="Messages from the public contact form land here."
        />
      ) : (
        <Card
          aria-busy={pager.isFetching || undefined}
          className={cn(pager.isPlaceholderData && "opacity-60 transition-opacity")}
        >
          <CardContent className="divide-y p-0">
            {rows.map((m) => (
              <Link
                key={m.id}
                href={`/portal/admin/inbox/${m.id}`}
                className={cn(
                  "hover:bg-accent/50 flex items-start gap-3 px-4 py-3 transition-colors",
                  !m.read && "bg-primary/[0.03]",
                )}
              >
                <span
                  className={cn(
                    "mt-1 flex size-7 shrink-0 items-center justify-center rounded-full",
                    m.read ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                  )}
                >
                  {m.read ? <MailOpen className="size-3.5" /> : <Mail className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className={cn("truncate text-sm", !m.read && "font-semibold")}>
                      {m.subject}
                    </p>
                    <Badge variant="outline" className="hidden shrink-0 capitalize sm:inline-flex">
                      {m.topic}
                    </Badge>
                    {m.handledAt ? (
                      <Badge variant="secondary" className="hidden shrink-0 sm:inline-flex">
                        Handled
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground truncate text-xs">
                    {m.name} · {m.email}
                  </p>
                  <p className="text-muted-foreground/80 mt-0.5 line-clamp-1 text-xs">{m.body}</p>
                </div>
                <span className="num text-muted-foreground shrink-0 text-xs">
                  {formatRelative(m.createdAt)}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
      {!pager.isPending && (rows.length > 0 || pager.hasPrev) ? (
        <PaginationBar
          pageIndex={pager.pageIndex}
          pageSize={pageSize}
          range={pager.range}
          hasPrev={pager.hasPrev}
          hasNext={pager.hasNext}
          busy={pager.isFetching}
          onPrev={pager.prev}
          onNext={pager.next}
          onPageSize={setPageSize}
        />
      ) : null}
    </div>
  );
}
