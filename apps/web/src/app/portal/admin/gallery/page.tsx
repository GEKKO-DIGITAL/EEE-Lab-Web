import type { Metadata } from "next";
import { Suspense } from "react";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { TableSkeleton } from "@/components/shared/skeletons";
import { GalleryAdmin } from "@/features/gallery/components/gallery-admin";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Gallery" };

export default async function AdminGalleryPage() {
  await requirePermission("gallery:manage");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader title="Gallery" description="Photo albums shown on the public site." />
      <Suspense fallback={<TableSkeleton rows={6} cols={3} />}>
        <GalleryAdmin />
      </Suspense>
    </div>
  );
}
