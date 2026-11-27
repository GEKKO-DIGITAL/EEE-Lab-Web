import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";

import { PROJECT_STATUS_LABEL } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listProjectsForStudent } from "@/features/projects/projects.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "My projects" };

export default async function MyProjectsPage() {
  const user = await requirePermission("projects:submit");
  const projects = user.personId ? await listProjectsForStudent(user.personId) : [];

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My projects"
        description="Theses, capstones and side projects. Drafts are private; your supervisor reviews a submission before it appears on the public site."
        action={
          <Button asChild size="sm" className="press">
            <Link href="/portal/projects/new">
              <Plus className="size-4" /> New project
            </Link>
          </Button>
        }
      />
      {!user.personId ? (
        <EmptyState
          icon={FlaskConical}
          title="Profile not linked"
          description="Projects are tied to your directory profile. The office links it during approval — contact them if this looks wrong."
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="No projects yet"
          description="Start a draft, add your teammates and supervisor, then submit it for review."
          action={
            <Button asChild size="sm">
              <Link href="/portal/projects/new">Start a draft</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/portal/projects/${p.id}`}
                className="hover:bg-accent/50 flex items-center gap-4 px-4 py-3.5 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{p.title}</p>
                  <p className="text-muted-foreground text-xs">
                    <span className="capitalize">{p.type}</span> ·{" "}
                    <span className="num">{p.year}</span>
                    {p.supervisor
                      ? ` · Supervised by ${p.supervisor.name}`
                      : " · No supervisor yet"}{" "}
                    · updated {formatRelative(p.updatedAt)}
                  </p>
                </div>
                <StatusPill status={p.status} aria-label={PROJECT_STATUS_LABEL[p.status]} />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
