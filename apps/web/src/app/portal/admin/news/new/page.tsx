import type { Metadata } from "next";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { NewsForm } from "@/features/news/components/news-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Write article" };

export default async function NewNewsPage() {
  const viewer = await requirePermission("news:draft");
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PortalPageHeader
        title="Write article"
        description={
          can(viewer.role, "news:publish")
            ? "Save a draft or publish straight away."
            : "Your draft goes to the office for publishing."
        }
      />
      <NewsForm
        news={null}
        canPublish={can(viewer.role, "news:publish")}
        backHref="/portal/admin/news"
      />
    </div>
  );
}
