import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { AccountsTable } from "@/features/accounts/components/accounts-table";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const viewer = await requirePermission("accounts:view");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Accounts"
        description="Everyone who can sign in. Change roles, link profiles, suspend access or sign someone out of every device."
      />
      <Suspense fallback={<TableSkeleton rows={8} cols={5} />}>
        <AccountsTable viewerRole={viewer.role} />
      </Suspense>
    </div>
  );
}
