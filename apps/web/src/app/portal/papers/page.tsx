import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";

import { can } from "@eee/rbac";
import { isPaperOnAuthorProfile, PAPER_TYPE_LABEL } from "@eee/schemas";

import { QuartileBadge } from "@/components/cards/quartile-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MyPaperRowActions } from "@/features/papers/components/my-paper-row-actions";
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
  const canPublishOrAdmin = can(user.role, "papers:publish") || can(user.role, "papers:edit-any");

  const rows = [
    ...authored.map((p) => {
      const isSubmitter = p.createdBy === user.uid;
      const onMyProfile = user.personId ? isPaperOnAuthorProfile(p, user.personId) : false;
      const canEdit = p.status !== "published" || isSubmitter || canPublishOrAdmin;
      const canDelete =
        (isSubmitter && (p.status !== "published" || can(user.role, "papers:publish"))) ||
        can(user.role, "papers:delete");
      return {
        id: p.id,
        title: p.title,
        year: p.year,
        createdAt: p.createdAt,
        type: p.type,
        quartile: p.quartile ?? null,
        isiQuartile: p.isiQuartile ?? null,
        venue: p.venue,
        status: p.status,
        authorNames: p.authorNames,
        isTaggedAuthor: true,
        isSubmitter,
        onMyProfile,
        canEdit,
        canDelete,
      };
    }),
    ...extra.map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      createdAt: p.createdAt,
      type: p.type,
      quartile: p.quartile ?? null,
      isiQuartile: p.isiQuartile ?? null,
      venue: p.venue,
      status: p.status,
      authorNames: p.authorNames,
      isTaggedAuthor: false,
      isSubmitter: true,
      onMyProfile: false,
      canEdit: true,
      canDelete:
        p.status !== "published" ||
        can(user.role, "papers:publish") ||
        can(user.role, "papers:delete"),
    })),
  ].sort((a, b) => b.year - a.year || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My papers"
        description="Publications you've submitted or been tagged on. Use the three-dot menu to add or remove any tagged paper from your public profile."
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
          description="Add your publications (or auto-fill from a DOI) to build your profile and the lab's research record."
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={
                        p.canEdit
                          ? `/portal/papers/${p.id}/edit`
                          : p.status === "published"
                            ? `/papers/${p.id}`
                            : `/portal/papers/${p.id}/edit`
                      }
                      className="hover:text-primary line-clamp-1 text-[15px] font-medium"
                    >
                      {p.title}
                    </Link>
                    <QuartileBadge quartile={p.quartile} isiQuartile={p.isiQuartile} />
                    {p.isTaggedAuthor && !p.onMyProfile ? (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-[10px] font-medium text-amber-800 dark:text-amber-300"
                      >
                        Tagged · Not on profile
                      </Badge>
                    ) : null}
                    {p.isTaggedAuthor && p.onMyProfile && !p.isSubmitter ? (
                      <Badge
                        variant="secondary"
                        className="bg-emerald-500/10 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        On your profile
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground truncate text-xs">
                    {joinNames(p.authorNames, 4)}
                    {p.venue ? ` · ${p.venue}` : ""} · {PAPER_TYPE_LABEL[p.type]}
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
                  <StatusPill status={p.status} />
                  <MyPaperRowActions
                    paperId={p.id}
                    title={p.title}
                    status={p.status}
                    editHref={`/portal/papers/${p.id}/edit`}
                    isTaggedAuthor={p.isTaggedAuthor}
                    onMyProfile={p.onMyProfile}
                    canEdit={p.canEdit}
                    canDelete={p.canDelete}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
