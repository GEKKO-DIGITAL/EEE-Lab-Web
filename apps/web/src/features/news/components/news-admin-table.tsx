"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { parseAsStringEnum, useQueryStates } from "nuqs";
import {
  Archive,
  Eye,
  EyeOff,
  Loader2,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { publishStatus, type PublishStatus } from "@eee/schemas";

import { AdminTable } from "@/components/admin/admin-table";
import { ConfirmAction } from "@/components/admin/confirm-action";
import type { ColumnDef } from "@/components/admin/data-table";
import { PublishStatusChips } from "@/components/admin/status-chips";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteNewsAction, setNewsStatusAction, togglePinAction } from "@/features/news/actions";
import { formatRelative } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { NewsAdminRow } from "@/app/api/admin/news/route";

export function NewsAdminTable({
  canPublish,
  canDelete,
}: {
  canPublish: boolean;
  canDelete: boolean;
}) {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...publishStatus.options]),
  });
  const params = useMemo(() => ({ status: filters.status }), [filters]);
  const qc = useQueryClient();
  const router = useRouter();
  const done = async (msg: string) => {
    toast.success(msg);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "table", "news"] }),
      qc.invalidateQueries({ queryKey: keys.news.all }),
    ]);
    router.refresh();
  };
  const [busyId, setBusyId] = useState<string | null>(null);
  const run = async (
    id: string,
    p: Promise<{ ok: boolean; error?: { title: string; description?: string } }>,
    msg: string,
  ) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const r = await p;
      if (r.ok) await done(msg);
      else
        toast.error(r.error?.title ?? "Something went wrong", {
          description: r.error?.description,
        });
    } catch {
      toast.error("Could not update article");
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<ColumnDef<NewsAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Article",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[11rem] sm:max-w-md md:max-w-xl">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.pinned ? <Pin className="text-primary size-3.5 shrink-0" /> : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs capitalize">
              {row.original.kind} · {row.original.audience}
              {row.original.authorName ? ` · ${row.original.authorName}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      },
      {
        id: "when",
        header: "Updated",
        accessorFn: (r) => r.updatedAt,
        cell: ({ row }) => (
          <span className="num text-muted-foreground text-xs">
            {row.original.status === "published" && row.original.publishedAt
              ? `Published ${formatRelative(row.original.publishedAt)}`
              : formatRelative(row.original.updatedAt)}
          </span>
        ),
        meta: { className: "hidden md:table-cell" },
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const n = row.original;
          if (!canPublish && !canDelete) return null;
          const busy = busyId === n.id;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Actions"
                  disabled={busy}
                  data-no-row
                >
                  {busy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <MoreHorizontal className="size-4" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canPublish ? (
                  <>
                    {n.status === "published" ? (
                      <DropdownMenuItem
                        disabled={busy}
                        onSelect={() =>
                          void run(
                            n.id,
                            setNewsStatusAction({ id: n.id, status: "draft" }),
                            "Unpublished",
                          )
                        }
                      >
                        <EyeOff className="size-4" /> Unpublish
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem
                        disabled={busy}
                        onSelect={() =>
                          void run(
                            n.id,
                            setNewsStatusAction({ id: n.id, status: "published" }),
                            "Published",
                          )
                        }
                      >
                        <Eye className="size-4" /> Publish
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      disabled={busy}
                      onSelect={() =>
                        void run(
                          n.id,
                          togglePinAction({ id: n.id, pinned: !n.pinned }),
                          n.pinned ? "Unpinned" : "Pinned",
                        )
                      }
                    >
                      {n.pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}{" "}
                      {n.pinned ? "Unpin" : "Pin"}
                    </DropdownMenuItem>
                    {n.status !== "archived" ? (
                      <DropdownMenuItem
                        disabled={busy}
                        onSelect={() =>
                          void run(
                            n.id,
                            setNewsStatusAction({ id: n.id, status: "archived" }),
                            "Archived",
                          )
                        }
                      >
                        <Archive className="size-4" /> Archive
                      </DropdownMenuItem>
                    ) : null}
                  </>
                ) : null}
                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <ConfirmAction
                      action={() => deleteNewsAction({ id: n.id })}
                      title="Delete this article?"
                      description="This cannot be undone."
                      confirmLabel="Delete"
                      successMessage="Article deleted"
                      invalidate={[["admin", "table", "news"]]}
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive w-full justify-start px-2 font-normal"
                    >
                      <Trash2 className="size-4" /> Delete
                    </ConfirmAction>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canPublish, canDelete],
  );

  return (
    <AdminTable<NewsAdminRow>
      queryKey={keys.admin.table("news", params)}
      path="/api/admin/news"
      params={params}
      columns={columns}
      rowHref={(r) => `/portal/admin/news/${r.id}/edit`}
      emptyMessage="No articles match."
      toolbar={
        <div className="flex flex-col gap-3">
          <div className="flex justify-end">
            <Button asChild className="press">
              <Link href="/portal/admin/news/new">
                <Plus className="size-4" /> Write article
              </Link>
            </Button>
          </div>
          <PublishStatusChips
            value={filters.status ?? ""}
            onChange={(v) => void setFilters({ status: v ? (v as PublishStatus) : null })}
          />
        </div>
      }
    />
  );
}
