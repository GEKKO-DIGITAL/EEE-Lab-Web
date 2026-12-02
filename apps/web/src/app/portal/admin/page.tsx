import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Inbox, UserCheck } from "lucide-react";

import { MultimeterStat } from "@/components/eee/multimeter-stat";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader, PortalSection } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listAudit } from "@/features/audit/audit.repo";
import { countPendingUsers, countUsers, listPendingUsers } from "@/features/auth/users.repo";
import { countUnread, listMessages } from "@/features/inbox/messages.repo";
import { countReviewQueue } from "@/features/projects/projects.repo";
import { getPublicStats } from "@/features/site/site.repo";
import { requireRole } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverview() {
  await requireRole("admin");
  const [stats, pendingCount, unread, reviewQueue, members, pending, inbox, audit] =
    await Promise.all([
      getPublicStats(),
      countPendingUsers(),
      countUnread(),
      countReviewQueue(null),
      countUsers([["status", "==", "active"]]),
      listPendingUsers({ limit: 5 }),
      listMessages({ filter: "unread", limit: 5 }),
      listAudit({ limit: 8 }),
    ]);

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title="Admin overview"
        description="What needs attention today, and the health of the public site."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MultimeterStat
          label="Awaiting approval"
          value={pendingCount}
          hint="Registration requests"
          tone={pendingCount ? "copper" : "default"}
        />
        <MultimeterStat
          label="Unread messages"
          value={unread}
          hint="Contact inbox"
          tone={unread ? "copper" : "default"}
        />
        <MultimeterStat
          label="Projects to review"
          value={reviewQueue}
          hint="Submitted by students"
        />
        <MultimeterStat
          label="Active members"
          value={members}
          hint={`${stats.students} students · ${stats.alumni} alumni · ${stats.teachers} faculty`}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <PortalSection
          title="Registration requests"
          action={
            <Link
              href="/portal/admin/registrations"
              className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Review all <ArrowRight className="size-3" />
            </Link>
          }
        >
          {pending.items.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="Queue is clear"
              description="New sign-ups will appear here."
            />
          ) : (
            <Card>
              <CardContent className="divide-y p-0">
                {pending.items.map((u) => (
                  <Link
                    key={u.uid}
                    href="/portal/admin/registrations"
                    className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.displayName}</p>
                      <p className="num text-muted-foreground truncate text-xs">
                        {u.requestedRole ?? "—"} · {u.requestedStudentId ?? "no ID"} ·{" "}
                        {u.requestedBatch ?? "—"}
                        {u.requestedGraduationYear ? ` · Grad ${u.requestedGraduationYear}` : ""}
                      </p>
                    </div>
                    <span className="num text-muted-foreground text-xs">
                      {formatRelative(u.createdAt)}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </PortalSection>

        <PortalSection
          title="Unread messages"
          action={
            <Link
              href="/portal/admin/inbox"
              className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Open inbox <ArrowRight className="size-3" />
            </Link>
          }
        >
          {inbox.items.length === 0 ? (
            <EmptyState icon={Inbox} title="Inbox is empty" />
          ) : (
            <Card>
              <CardContent className="divide-y p-0">
                {inbox.items.map((m) => (
                  <Link
                    key={m.id}
                    href={`/portal/admin/inbox/${m.id}`}
                    className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.subject}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {m.name} · {m.topic}
                      </p>
                    </div>
                    <span className="num text-muted-foreground text-xs">
                      {formatRelative(m.createdAt)}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </PortalSection>
      </div>

      <PortalSection
        title="Recent activity"
        action={
          <Button variant="ghost" size="sm" asChild>
            <Link href="/portal/admin/activity">Full log</Link>
          </Button>
        }
      >
        <Card>
          <CardContent className="divide-y p-0">
            {audit.items.length === 0 ? (
              <p className="text-muted-foreground px-4 py-6 text-center text-sm">
                No activity yet.
              </p>
            ) : (
              audit.items.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <StatusPill
                    status={a.action.split(".")[0] ?? "draft"}
                    className="w-24 justify-center"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{a.actorName}</span>{" "}
                    <span className="text-muted-foreground">{describe(a.action)}</span>{" "}
                    {a.targetLabel ? <span className="font-medium">{a.targetLabel}</span> : null}
                  </span>
                  <span className="num text-muted-foreground shrink-0 text-xs">
                    {formatRelative(a.at)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </PortalSection>
    </div>
  );
}

function describe(action: string) {
  const [, verb] = action.split(".");
  return (verb ?? action).replace(/-/g, " ");
}
