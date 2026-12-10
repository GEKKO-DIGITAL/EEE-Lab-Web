"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, ExternalLink, Inbox } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";

export type PendingApprovalRow = {
  id: string;
  kind: "supervisor" | "graduation-upgrade" | "graduation-extend";
  personName: string;
  personSlug: string;
  /** Admin edit href — existing admin routes use document ids. */
  reviewHref: string;
  studentId: string | null;
  batch: string | null;
  summary: string;
  detail: string | null;
  meta: string | null;
  createdAt: string;
};

const KIND_LABEL: Record<PendingApprovalRow["kind"], string> = {
  supervisor: "Supervisor allocation",
  "graduation-upgrade": "Early Alumni upgrade",
  "graduation-extend": "Graduation extension",
};

/**
 * Staff My Profile → Pending Approvals. Tabular queue; row opens a detail modal.
 */
export function ProfilePendingApprovalsPanel({ rows }: { rows: PendingApprovalRow[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => rows.find((r) => r.id === selectedId) ?? null, [rows, selectedId]);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="No pending approvals"
        description="Supervisor allocation and graduation requests from students appear here when they need a decision."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-xs">
        Requests waiting for a decision. Open a row for the full context, then continue in the admin
        queue to approve or decline.
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Person</TableHead>
              <TableHead className="hidden sm:table-cell">Summary</TableHead>
              <TableHead className="w-28">Submitted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.id}
                className="hover:bg-muted/40 cursor-pointer"
                onClick={() => setSelectedId(row.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(row.id);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Open ${KIND_LABEL[row.kind]} for ${row.personName}`}
              >
                <TableCell className="text-sm font-medium">{KIND_LABEL[row.kind]}</TableCell>
                <TableCell className="min-w-[10rem]">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">{row.personName}</span>
                    <span className="text-muted-foreground num text-xs">
                      {[row.studentId, row.batch ? `Batch ${row.batch}` : null]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground hidden max-w-[20rem] truncate text-sm sm:table-cell">
                  {row.summary}
                </TableCell>
                <TableCell className="num text-muted-foreground text-xs">
                  {formatDate(row.createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={selected != null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-w-lg">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <ClipboardCheck className="size-4 shrink-0" />
                  {KIND_LABEL[selected.kind]}
                </DialogTitle>
                <DialogDescription>
                  From {selected.personName}
                  {selected.studentId ? ` · ${selected.studentId}` : ""}
                  {selected.batch ? ` · Batch ${selected.batch}` : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                    Summary
                  </p>
                  <p className="mt-1">{selected.summary}</p>
                </div>
                {selected.detail ? (
                  <div>
                    <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                      Request details
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{selected.detail}</p>
                  </div>
                ) : null}
                {selected.meta ? (
                  <div>
                    <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                      Notes
                    </p>
                    <p className="mt-1">{selected.meta}</p>
                  </div>
                ) : null}
                <p className="text-muted-foreground num text-xs">
                  Submitted {formatDate(selected.createdAt)}
                </p>
              </div>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button type="button" variant="ghost" onClick={() => setSelectedId(null)}>
                  Close
                </Button>
                <Button type="button" asChild>
                  <Link href={selected.reviewHref}>
                    <ExternalLink className="size-4" /> Open review
                  </Link>
                </Button>
                <Button type="button" variant="outline" asChild>
                  <Link href={`/people/${selected.personSlug}`} target="_blank" rel="noreferrer">
                    Public profile
                  </Link>
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
