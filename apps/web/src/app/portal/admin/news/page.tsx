import type { Metadata } from "next";
import { Suspense } from "react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { NewsAdminTable } from "@/features/news/components/news-admin-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "News & notices" };

export default async function AdminNewsPage() {
  const viewer = await requirePermission("news:draft");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="News & notices"
        description="Articles, notices and announcements. Drafts are only visible here until published."
      />
      <Suspense fallback={<TableSkeleton rows={10} cols={4} />}>
        <NewsAdminTable
          canPublish={can(viewer.role, "news:publish")}
          canDelete={can(viewer.role, "news:delete")}
        />
      </Suspense>
    </div>
  );
}
