"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { parseAsStringEnum, useQueryStates } from "nuqs";
import {
  ClipboardCheck,
  Eye,
  EyeOff,
  Loader2,
  MoreHorizontal,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import {
  PROJECT_STATUS_LABEL,
  projectStatus,
  type ProjectStatus,
  type ProjectType,
} from "@eee/schemas";

const PROJECT_TYPE_LABEL: Record<ProjectType, string> = {
  project: "Project",
  thesis: "Thesis",
  capstone: "Capstone",
};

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
import {
  deleteProjectAction,
  featureProjectAction,
  republishProjectAction,
  unpublishProjectAction,
} from "@/features/projects/admin-actions";
import { joinNames } from "@/lib/format";
import { keys } from "@/lib/query/keys";
import type { ProjectAdminRow } from "@/app/api/admin/projects/route";

export function ProjectsAdminTable() {
  const [filters, setFilters] = useQueryStates({
    status: parseAsStringEnum([...projectStatus.options]),
  });
  const params = useMemo(() => ({ status: filters.status }), [filters]);
  const qc = useQueryClient();
  const router = useRouter();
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
      if (r.ok) {
        toast.success(msg);
        void qc.invalidateQueries({ queryKey: ["admin", "table", "projects"] });
        router.refresh();
      } else
        toast.error(r.error?.title ?? "Something went wrong", {
          description: r.error?.description,
        });
    } catch {
      toast.error("Could not update project");
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo<ColumnDef<ProjectAdminRow, unknown>[]>(
    () => [
      {
        id: "title",
        header: "Project",
        accessorFn: (r) => r.title,
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[11rem] sm:max-w-md md:max-w-xl">
            <p className="flex items-center gap-1.5 font-medium">
              {row.original.featured ? (
                <Star className="fill-warning text-warning size-3.5 shrink-0" />
              ) : null}
              <span className="truncate">{row.original.title}</span>
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {PROJECT_TYPE_LABEL[row.original.type]} ·{" "}
              {joinNames(
                row.original.students.map((s) => s.name),
                2,
              )}
              {row.original.supervisor ? ` · Supervisor ${row.original.supervisor.name}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "year",
        header: "Year",
        accessorFn: (r) => r.year,
        cell: ({ row }) => <span className="num">{row.original.year}</span>,
        meta: { className: "hidden sm:table-cell" },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => r.status,
        cell: ({ row }) => (
          <StatusPill
            status={row.original.status}
            label={PROJECT_STATUS_LABEL[row.original.status]}
          />
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        meta: { align: "right" as const },
        cell: ({ row }) => {
          const p = row.original;
          const busy = busyId === p.id;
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
              <DropdownMenuContent align="end" className="w-52">
                {p.status === "submitted" ? (
                  <DropdownMenuItem asChild>
                    <Link href={`/portal/teach/reviews/${p.id}`}>
                      <ClipboardCheck className="size-4" /> Review
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {p.status === "published" ? (
                  <>
                    <DropdownMenuItem
                      disabled={busy}
                      onSelect={() =>
                        void run(
                          p.id,
                          featureProjectAction({ id: p.id, featured: !p.featured }),
                          p.featured ? "Removed from featured" : "Featured on the landing page",
                        )
                      }
                    >
                      {p.featured ? <StarOff className="size-4" /> : <Star className="size-4" />}{" "}
                      {p.featured ? "Unfeature" : "Feature"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={busy}
                      onSelect={() =>
                        void run(
                          p.id,
                          unpublishProjectAction({ id: p.id }),
                          "Project hidden from the public site",
                        )
                      }
                    >
                      <EyeOff className="size-4" /> Unpublish
                    </DropdownMenuItem>
                  </>
                ) : null}
                {p.status === "approved" ? (
                  <DropdownMenuItem
                    disabled={busy}
                    onSelect={() =>
                      void run(p.id, republishProjectAction({ id: p.id }), "Project published")
                    }
                  >
                    <Eye className="size-4" /> Publish
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <ConfirmAction
                  action={() => deleteProjectAction({ id: p.id })}
                  title="Delete this project?"
                  description="The students lose their submission and review history. Prefer Unpublish if it just shouldn't be public."
                  confirmLabel="Delete"
                  successMessage="Project deleted"
                  invalidate={[["admin", "table", "projects"]]}
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive w-full justify-start px-2 font-normal"
                >
                  <Trash2 className="size-4" /> Delete
                </ConfirmAction>
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <AdminTable<ProjectAdminRow>
      queryKey={keys.admin.table("projects", params)}
      path="/api/admin/projects"
      params={params}
      columns={columns}
      rowHref={(r) =>
        r.status === "published" ? `/projects/${r.slug}` : `/portal/projects/${r.id}`
      }
      emptyMessage="No projects match."
      toolbar={
        <PublishStatusChips
          value={filters.status ?? ""}
          onChange={(v) => void setFilters({ status: v ? (v as ProjectStatus) : null })}
          options={projectStatus.options.map((s) => ({ value: s, label: PROJECT_STATUS_LABEL[s] }))}
        />
      }
    />
  );
}
