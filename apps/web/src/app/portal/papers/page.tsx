import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ExternalLink, Pencil, Plus } from "lucide-react";

import { can } from "@eee/rbac";
import { PAPER_TYPE_LABEL } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DeletePaperButton } from "@/features/papers/components/delete-paper-button";
import { listPapers, listPapersForAuthorAll } from "@/features/papers/papers.repo";
import { requirePermission } from "@/lib/auth/guards";
import { joinNames } from "@/lib/format";

export const metadata: Metadata = { title: "My papers" };

export default async function PortalPapersPage() {
  const user = await requirePermission("papers:create");
  const [authored, created] = await Promise.all([
    user.personId ? listPapersForAuthorAll(user.personId) : [],
    listPapers({ createdBy: user.uid, status: "all", limit: 100 }),
  ]);

  const seen = new Set(authored.map((p) => p.id));
  const extra = created.items.filter((p) => !seen.has(p.id));
  const rows = [
    ...authored.map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      createdAt: p.createdAt,
      type: p.type,
      venue: p.venue,
      status: p.status,
      authorNames: p.authorNames,
      canDelete: p.createdBy === user.uid || can(user.role, "papers:delete"),
    })),
    ...extra.map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      createdAt: p.createdAt,
      type: p.type,
      venue: p.venue,
      status: p.status,
      authorNames: p.authorNames,
      canDelete: true,
    })),
  ].sort((a, b) => b.year - a.year || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My papers"
        description="Publications you've authored or submitted. Submissions are reviewed by an admin before appearing on the public site."
        action={
          <Button asChild size="sm" className="press">
            <Link href="/portal/papers/new">
              <Plus className="size-4" /> Add paper
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No papers yet"
          description="Add your publications to build your profile and the department's research record."
          action={
            <Button asChild size="sm">
              <Link href="/portal/papers/new">Add your first paper</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3.5 sm:flex-nowrap sm:gap-4"
              >
                <span className="num text-muted-foreground w-12 shrink-0 text-sm">{p.year}</span>
                <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-auto">
                  <Link
                    href={`/portal/papers/${p.id}/edit`}
                    className="hover:text-primary line-clamp-1 text-[15px] font-medium"
                  >
                    {p.title}
                  </Link>
                  <p className="text-muted-foreground truncate text-xs">
                    {joinNames(p.authorNames, 4)}
                    {p.venue ? ` · ${p.venue}` : ""} · {PAPER_TYPE_LABEL[p.type]}
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
                  <StatusPill status={p.status} />
                  <div className="flex shrink-0 items-center gap-1">
                    {p.status === "published" ? (
                      <Button variant="ghost" size="icon" asChild aria-label="View public page">
                        <Link href={`/papers/${p.id}`} target="_blank">
                          <ExternalLink className="size-4" />
                        </Link>
                      </Button>
                    ) : null}
                    <Button variant="ghost" size="icon" asChild aria-label="Edit paper">
                      <Link href={`/portal/papers/${p.id}/edit`}>
                        <Pencil className="size-4" />
                      </Link>
                    </Button>
                    {p.canDelete ? <DeletePaperButton id={p.id} title={p.title} /> : null}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
