import { z } from "zod";

import { baseDoc, isoDate, longText, mediumText, publishStatus, slug, storagePath } from "./common";
import { mediaIdSchema } from "./media";

export const newsAudience = z.enum(["public", "members", "students", "alumni"]);
export type NewsAudience = z.infer<typeof newsAudience>;

export const newsKind = z.enum(["news", "notice", "announcement", "achievement"]);
export type NewsKind = z.infer<typeof newsKind>;

/** `news/{id}` */
export const newsSchema = baseDoc.extend({
  slug,
  title: z.string().trim().min(3).max(200),
  excerpt: mediumText.nullable().default(null),
  /** Markdown body. */
  body: longText.default(""),
  kind: newsKind.default("news"),
  coverPath: storagePath.nullable().default(null),
  audience: newsAudience.default("public"),
  pinned: z.boolean().default(false),
  status: publishStatus.default("draft"),
  publishedAt: isoDate.nullable().default(null),
  authorName: z.string().nullable().default(null),
  searchTokens: z.array(z.string()).default([]),
});
export type News = z.infer<typeof newsSchema>;

export const newsInput = z.object({
  title: z.string().trim().min(3).max(200),
  excerpt: mediumText.optional().or(z.literal("")),
  body: longText.default(""),
  kind: newsKind.default("news"),
  audience: newsAudience.default("public"),
  pinned: z.boolean().default(false),
  coverMediaId: mediaIdSchema.nullable().optional(),
});
export type NewsInput = z.infer<typeof newsInput>;

export const newsPublicSchema = newsSchema.omit({
  searchTokens: true,
  tenantId: true,
  createdBy: true,
  coverPath: true,
});
export type NewsPublic = z.infer<typeof newsPublicSchema> & { coverUrl: string | null };
