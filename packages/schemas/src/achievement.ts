import { z } from "zod";

import { baseDoc, docId, mediumText, personRef, publishStatus, url, yearSchema } from "./common";

export const achievementKind = z.enum([
  "award",
  "grant",
  "competition",
  "scholarship",
  "recognition",
]);
export type AchievementKind = z.infer<typeof achievementKind>;

export const ACHIEVEMENT_KIND_LABEL: Record<AchievementKind, string> = {
  award: "Award",
  grant: "Grant",
  competition: "Competition",
  scholarship: "Scholarship",
  recognition: "Recognition",
};

/** `achievements/{id}` */
export const achievementSchema = baseDoc.extend({
  title: z.string().trim().min(3).max(200),
  kind: achievementKind,
  year: yearSchema,
  awardedBy: z.string().trim().max(160).nullable().default(null),
  description: mediumText.nullable().default(null),
  recipients: z.array(personRef).max(12).default([]),
  recipientIds: z.array(docId).default([]),
  /** Grants: amount in local currency, optional. */
  amount: z.number().min(0).nullable().default(null),
  link: url.nullable().default(null),
  status: publishStatus.default("published"),
  featured: z.boolean().default(false),
});
export type Achievement = z.infer<typeof achievementSchema>;

export const achievementInput = z.object({
  title: z.string().trim().min(3).max(200),
  kind: achievementKind,
  year: yearSchema,
  awardedBy: z.string().trim().max(160).optional().or(z.literal("")),
  description: mediumText.optional().or(z.literal("")),
  recipientIds: z.array(docId).max(12).default([]),
  amount: z.coerce.number().min(0).optional().nullable(),
  link: url.optional().or(z.literal("")),
  featured: z.boolean().default(false),
});
export type AchievementInput = z.infer<typeof achievementInput>;

export type AchievementPublic = Omit<Achievement, "tenantId" | "createdBy">;
