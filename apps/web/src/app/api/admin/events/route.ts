import { pageParams, publishStatus, type Event } from "@eee/schemas";

import { listEventsAdmin } from "@/features/events/events.repo";
import { createAdminListHandler } from "@/lib/api/admin-list-handler";

const query = pageParams.extend({ status: publishStatus.optional().nullable() });

export type EventAdminRow = Pick<
  Event,
  | "id"
  | "slug"
  | "title"
  | "type"
  | "startAt"
  | "endAt"
  | "location"
  | "format"
  | "isOnline"
  | "status"
  | "audience"
  | "registrationOpen"
  | "registeredCount"
  | "capacity"
  | "featured"
  | "updatedAt"
>;

export const GET = createAdminListHandler("events:edit-any", query, async (p) => {
  const page = await listEventsAdmin({
    status: p.status ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
  });
  const items: EventAdminRow[] = page.items.map((e) => ({
    id: e.id,
    slug: e.slug,
    title: e.title,
    type: e.type,
    startAt: e.startAt,
    endAt: e.endAt,
    location: e.location,
    format: e.format,
    isOnline: e.isOnline,
    status: e.status,
    audience: e.audience,
    registrationOpen: e.registrationOpen,
    registeredCount: e.registeredCount,
    capacity: e.capacity,
    featured: e.featured,
    updatedAt: e.updatedAt,
  }));
  return { ...page, items };
});
