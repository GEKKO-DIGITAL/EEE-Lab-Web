import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { EventsBrowser } from "@/features/events/components/events-browser";
import { listEvents, listMyRegistrations } from "@/features/events/events.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Events" };

export default async function PortalEventsPage() {
  const user = await requireMember();
  const initialPage = await listEvents({
    scope: "upcoming",
    limit: DEFAULT_PAGE_SIZE,
    includeMembersOnly: true,
  });
  const registered = await listMyRegistrations(
    user.uid,
    initialPage.items.map((e) => e.id),
  );
  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Events"
        description="Seminars, workshops and reunions. Register from here; members-only events are included."
      />
      <EventsBrowser
        initialPage={initialPage}
        hrefBase="/portal/events"
        registeredIds={[...registered]}
      />
    </div>
  );
}
