import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { RowListSkeleton } from "@/components/shared/skeletons";
import { InboxList } from "@/features/inbox/components/inbox-list";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxPage() {
  await requirePermission("inbox:view");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Inbox"
        description="Messages sent through the public contact form."
      />
      <Suspense fallback={<RowListSkeleton count={6} />}>
        <InboxList />
      </Suspense>
    </div>
  );
}
