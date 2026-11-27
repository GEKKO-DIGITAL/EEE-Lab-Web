import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";

import { atLeast } from "@eee/rbac";

import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { listProjects, listProjectsForReview } from "@/features/projects/projects.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Project reviews" };

export default async function ReviewsPage() {
  const user = await requirePermission("projects:review");
  const all = atLeast(user.role, "admin");
  const supervisorId = all ? null : user.personId;
  const [queue, recent] = await Promise.all([
    listProjectsForReview(supervisorId),
    supervisorId ? listProjects({ supervisorId, status: "all", limit: 20 }) : null,
  ]);
  const reviewed = recent?.items.filter((p) => p.status !== "submitted") ?? [];

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title="Project reviews"
        description={
          all
            ? "Every submission awaiting a decision."
            : "Submissions from students who named you as supervisor."
        }
      />

      <section className="flex flex-col gap-3">
        <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
          Awaiting review{" "}
          <span className="num bg-copper/15 text-copper ml-1 rounded-full px-1.5 py-0.5 text-[10px]">
            {queue.length}
          </span>
        </h2>
        {queue.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Queue is clear"
            description="New submissions will appear here with a badge in the sidebar."
          />
        ) : (
          <Card>
            <CardContent className="divide-y p-0">
              {queue.map((p) => (
                <Link
                  key={p.id}
                  href={`/portal/teach/reviews/${p.id}`}
                  className="hover:bg-accent/50 flex items-center gap-4 px-4 py-3.5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{p.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {p.students.map((s) => s.name).join(", ")} ·{" "}
                      <span className="capitalize">{p.type}</span> {p.year} · submitted{" "}
                      {formatRelative(p.submittedAt)}
                    </p>
                  </div>
                  <StatusPill status={p.status} />
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </section>

      {reviewed.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
            Recently supervised
          </h2>
          <Card>
            <CardContent className="divide-y p-0">
              {reviewed.map((p) => (
                <Link
                  key={p.id}
                  href={`/portal/teach/reviews/${p.id}`}
                  className="hover:bg-accent/50 flex items-center gap-4 px-4 py-3 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {p.students.map((s) => s.name).join(", ")} · {p.year}
                    </p>
                  </div>
                  <StatusPill status={p.status} />
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
