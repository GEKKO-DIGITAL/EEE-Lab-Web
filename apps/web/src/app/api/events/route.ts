import { isMember } from "@eee/rbac";

import { listEvents } from "@/features/events/events.repo";
import { eventsListQuery } from "@/features/events/params";
import { createListHandler } from "@/lib/api/list-handler";

export const GET = createListHandler(eventsListQuery, (p, viewer) =>
  listEvents({
    scope: p.scope,
    type: p.type ?? null,
    limit: p.limit,
    cursor: p.cursor ?? null,
    includeMembersOnly: isMember(viewer?.role),
  }),
);
