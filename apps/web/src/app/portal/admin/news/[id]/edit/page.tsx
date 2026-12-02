import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { NewsForm } from "@/features/news/components/news-form";
import { getNews } from "@/features/news/news.repo";
import { requirePermission } from "@/lib/auth/guards";
import { resolveUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Edit article" };

export default async function EditNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePermission("news:draft");
  const { id } = await params;
  const n = await getNews(id);
  if (!n) notFound();
  const canPublish = can(viewer.role, "news:publish");
  if (!canPublish && (n.createdBy !== viewer.uid || n.status === "published")) notFound();
  const coverUrl = await resolveUrl(n.coverPath);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href="/portal/admin/news"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> News
      </Link>
      <PortalPageHeader
        title="Edit article"
        description={n.title}
        action={
          n.status === "published" ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/news/${n.slug}`} target="_blank">
                <ExternalLink className="size-4" /> View
              </Link>
            </Button>
          ) : undefined
        }
      />
      <NewsForm
        news={n}
        initialCoverUrl={coverUrl}
        canPublish={canPublish}
        backHref="/portal/admin/news"
      />
    </div>
  );
}
