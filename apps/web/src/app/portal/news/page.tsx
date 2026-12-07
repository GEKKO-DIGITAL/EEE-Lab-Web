import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { NewsBrowser } from "@/features/news/components/news-browser";
import { listNews } from "@/features/news/news.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "News & notices" };

export default async function PortalNewsPage() {
  const user = await requireMember();
  const initialPage = await listNews({ role: user.role, limit: DEFAULT_PAGE_SIZE });
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="News & notices"
        description="Department news plus notices addressed to members, students or alumni."
      />
      <NewsBrowser initialPage={initialPage} hrefBase="/portal/news" showAudience />
    </div>
  );
}
