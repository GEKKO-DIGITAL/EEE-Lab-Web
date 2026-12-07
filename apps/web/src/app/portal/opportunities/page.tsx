import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader, PortalSection } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OpportunitiesBrowser } from "@/features/opportunities/components/opportunities-browser";
import { listOpportunities } from "@/features/opportunities/opportunities.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";

export const metadata: Metadata = { title: "Opportunities" };

export default async function OpportunitiesPage() {
  const user = await requirePermission("opportunities:apply");
  const canPost = can(user.role, "opportunities:post");
  const [initialPage, mine] = await Promise.all([
    listOpportunities({ limit: DEFAULT_PAGE_SIZE }),
    canPost ? listOpportunities({ postedByUid: user.uid, status: "all", limit: 20 }) : null,
  ]);

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title="Opportunities"
        description="Jobs, internships, scholarships and research positions shared by alumni, faculty and partners."
        action={
          canPost ? (
            <Button asChild size="sm" className="press">
              <Link href="/portal/opportunities/new">
                <Plus className="size-4" /> Post an opportunity
              </Link>
            </Button>
          ) : null
        }
      />
      <OpportunitiesBrowser initialPage={initialPage} />
      {mine && mine.items.length > 0 ? (
        <PortalSection title="Posted by you">
          <Card>
            <CardContent className="divide-y p-0">
              {mine.items.map((o) => (
                <Link
                  key={o.id}
                  href={`/portal/opportunities/${o.id}`}
                  className="hover:bg-accent/50 flex items-center gap-4 px-4 py-3 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{o.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {o.organization} · posted {formatRelative(o.createdAt)} ·{" "}
                      <span className="num">{o.applicantCount}</span> applicants
                    </p>
                  </div>
                  <StatusPill
                    status={
                      o.status === "review"
                        ? "pending"
                        : o.status === "published"
                          ? "open"
                          : o.status
                    }
                  />
                </Link>
              ))}
            </CardContent>
          </Card>
        </PortalSection>
      ) : null}
    </div>
  );
}
