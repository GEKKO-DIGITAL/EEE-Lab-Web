import { z } from "zod";

import { baseDoc, docId, longText, mediumText, slug, storagePath } from "./common";
import { mediaIdSchema } from "./media";

/** `researchAreas/{id}` */
export const researchAreaSchema = baseDoc.extend({
  slug,
  name: z.string().trim().min(2).max(120),
  summary: mediumText.nullable().default(null),
  description: longText.nullable().default(null),
  headPersonId: docId.nullable().default(null),
  headName: z.string().nullable().default(null),
  coverPath: storagePath.nullable().default(null),
  /** Lucide icon name used on cards. */
  icon: z.string().max(40).default("cpu"),
  memberCount: z.number().int().min(0).default(0),
  paperCount: z.number().int().min(0).default(0),
  projectCount: z.number().int().min(0).default(0),
  order: z.number().int().default(100),
  active: z.boolean().default(true),
});
export type ResearchArea = z.infer<typeof researchAreaSchema>;

export const researchAreaInput = z.object({
  name: z.string().trim().min(2).max(120),
  summary: mediumText.optional().or(z.literal("")),
  description: longText.optional().or(z.literal("")),
  headPersonId: docId.optional().nullable(),
  icon: z.string().max(40).default("cpu"),
  order: z.coerce.number().int().default(100),
  active: z.boolean().default(true),
  coverMediaId: mediaIdSchema.nullable().optional(),
});
export type ResearchAreaInput = z.infer<typeof researchAreaInput>;

export type ResearchAreaPublic = Omit<ResearchArea, "tenantId" | "createdBy" | "coverPath"> & {
  coverUrl?: string | null;
};
