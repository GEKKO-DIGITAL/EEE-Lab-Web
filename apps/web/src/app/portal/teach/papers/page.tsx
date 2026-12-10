import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Pencil, Plus } from "lucide-react";

import { PAPER_TYPE_LABEL } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listPapers, listPapersForAuthorAll } from "@/features/papers/papers.repo";
import { requirePermission } from "@/lib/auth/guards";
import { joinNames } from "@/lib/format";

export const metadata: Metadata = { title: "My papers" };

export default async function TeachPapersPage() {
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
      type: p.type,
      venue: p.venue,
      status: p.status,
      authorNames: p.authorNames,
    })),
    ...extra.map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      type: p.type,
      venue: p.venue,
      status: p.status,
      authorNames: p.authorNames,
    })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My papers"
        description="Publications you've authored or added. Published papers appear on the public site and on each author's profile."
        action={
          <Button asChild size="sm" className="press">
            <Link href="/portal/teach/papers/new">
              <Plus className="size-4" /> Add paper
            </Link>
          </Button>
        }
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No papers yet"
          description="Add your publications to build your profile and the department's record."
          action={
            <Button asChild size="sm">
              <Link href="/portal/teach/papers/new">Add your first paper</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {rows.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:flex-nowrap"
              >
                <span className="num text-muted-foreground w-12 shrink-0 text-sm">{p.year}</span>
                <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-auto">
                  <Link
                    href={
                      p.status === "published"
                        ? `/papers/${p.id}`
                        : `/portal/teach/papers/${p.id}/edit`
                    }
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
                  <Button variant="ghost" size="icon" asChild aria-label="Edit">
                    <Link href={`/portal/teach/papers/${p.id}/edit`}>
                      <Pencil className="size-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
