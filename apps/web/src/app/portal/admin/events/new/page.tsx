import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { EventForm } from "@/features/events/components/event-form";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "New event" };

export default async function AdminNewEventPage() {
  await requirePermission("events:edit-any");
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader title="New event" />
      <EventForm
        event={null}
        initialOrganizers={[]}
        canPublish
        canFeature
        backHref="/portal/admin/events"
      />
    </div>
  );
}
