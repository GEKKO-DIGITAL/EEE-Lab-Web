import { z } from "zod";

import { eventType, pageParams } from "@eee/schemas";

export const eventsListQuery = pageParams.extend({
  scope: z.enum(["upcoming", "past"]).default("upcoming"),
  type: eventType.optional(),
});
export type EventsListQuery = z.infer<typeof eventsListQuery>;
