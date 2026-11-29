import { z } from "zod";

import {
  baseDoc,
  docId,
  isoDate,
  longText,
  mediumText,
  personRef,
  publishStatus,
  slug,
  storagePath,
} from "./common";
import { mediaIdSchema } from "./media";

export const eventType = z.enum([
  "seminar",
  "workshop",
  "competition",
  "conference",
  "reunion",
  "webinar",
  "other",
]);
export type EventType = z.infer<typeof eventType>;

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  seminar: "Seminar",
  workshop: "Workshop",
  competition: "Competition",
  conference: "Conference",
  reunion: "Reunion",
  webinar: "Webinar",
  other: "Event",
};

/** `events/{id}` */
export const eventSchema = baseDoc.extend({
  slug,
  title: z.string().trim().min(3).max(200),
  summary: mediumText.nullable().default(null),
  description: longText.nullable().default(null),
  type: eventType,
  startAt: isoDate,
  endAt: isoDate.nullable().default(null),
  location: z.string().trim().max(200).nullable().default(null),
  isOnline: z.boolean().default(false),
  coverPath: storagePath.nullable().default(null),
  status: publishStatus.default("draft"),
  registrationOpen: z.boolean().default(false),
  registrationDeadline: isoDate.nullable().default(null),
  capacity: z.number().int().min(0).nullable().default(null),
  registeredCount: z.number().int().min(0).default(0),
  organizers: z.array(personRef).max(10).default([]),
  organizerIds: z.array(docId).default([]),
  audience: z.enum(["public", "members", "students", "alumni"]).default("public"),
  featured: z.boolean().default(false),
  searchTokens: z.array(z.string()).default([]),
});
export type Event = z.infer<typeof eventSchema>;

/** `events/{id}/registrations/{uid}` */
export const eventRegistrationSchema = z.object({
  uid: z.string(),
  personId: docId.nullable(),
  name: z.string(),
  email: z.string(),
  registeredAt: isoDate,
  status: z.enum(["registered", "waitlisted", "cancelled", "attended"]).default("registered"),
});
export type EventRegistration = z.infer<typeof eventRegistrationSchema>;

export const eventInput = z.object({
  title: z.string().trim().min(3).max(200),
  summary: mediumText.optional().or(z.literal("")),
  description: longText.optional().or(z.literal("")),
  type: eventType,
  startAt: isoDate,
  endAt: isoDate.optional().nullable(),
  location: z.string().trim().max(200).optional().or(z.literal("")),
  isOnline: z.boolean().default(false),
  registrationOpen: z.boolean().default(false),
  registrationDeadline: isoDate.optional().nullable(),
  capacity: z.coerce.number().int().min(0).optional().nullable(),
  organizerIds: z.array(docId).max(10).default([]),
  audience: z.enum(["public", "members", "students", "alumni"]).default("public"),
  featured: z.boolean().default(false),
  coverMediaId: mediaIdSchema.nullable().optional(),
});
export type EventInput = z.infer<typeof eventInput>;

export const eventPublicSchema = eventSchema.omit({
  searchTokens: true,
  tenantId: true,
  createdBy: true,
  coverPath: true,
});
export type EventPublic = z.infer<typeof eventPublicSchema> & { coverUrl: string | null };
