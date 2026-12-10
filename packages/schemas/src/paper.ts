import { z } from "zod";

import {
  baseDoc,
  docId,
  longText,
  personRef,
  publishStatus,
  shortText,
  storagePath,
  url,
  yearSchema,
} from "./common";

export const paperType = z.enum([
  "journal",
  "conference",
  "book-chapter",
  "thesis",
  "preprint",
  "patent",
]);
export type PaperType = z.infer<typeof paperType>;

export const PAPER_TYPE_LABEL: Record<PaperType, string> = {
  journal: "Journal",
  conference: "Conference",
  "book-chapter": "Book chapter",
  thesis: "Thesis",
  preprint: "Preprint",
  patent: "Patent",
};

export const paperAuthor = personRef.partial({ personId: true, slug: true }).extend({
  order: z.number().int().min(0),
  external: z.boolean().default(false),
  corresponding: z.boolean().default(false),
});
export type PaperAuthor = z.infer<typeof paperAuthor>;

/** `papers/{id}` */
export const paperSchema = baseDoc.extend({
  title: z.string().trim().min(3).max(300),
  titleLower: z.string(),
  abstract: longText.nullable().default(null),
  year: yearSchema,
  venue: z.string().trim().max(200).nullable().default(null),
  type: paperType,
  doi: z.string().trim().max(120).nullable().default(null),
  externalUrl: url.nullable().default(null),
  pdfPath: storagePath.nullable().default(null),
  authors: z.array(paperAuthor).min(1).max(30),
  authorIds: z.array(docId).default([]),
  authorNames: z.array(z.string()).default([]),
  researchAreaIds: z.array(docId).default([]),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  status: publishStatus.default("draft"),
  featured: z.boolean().default(false),
  /** Whether this paper is MRSL-affiliated and shown in the public MRSL Publications section (`/papers`). Defaults to true when omitted. */
  mrslAffiliated: z.boolean().optional(),
  /** Deterministic key for papers auto-synced from a member's profile publications. */
  profileSourceKey: z.string().trim().max(120).nullable().optional(),
  citationCount: z.number().int().min(0).nullable().default(null),
  publishedAt: z.string().nullable().default(null),
  searchTokens: z.array(z.string()).default([]),
});
export type Paper = z.infer<typeof paperSchema>;

export const paperInput = z.object({
  title: z.string().trim().min(3).max(300),
  abstract: longText.optional().or(z.literal("")),
  year: yearSchema,
  venue: z.string().trim().max(200).optional().or(z.literal("")),
  type: paperType,
  doi: z.string().trim().max(120).optional().or(z.literal("")),
  externalUrl: url.optional().or(z.literal("")),
  authors: z
    .array(
      z.object({
        personId: docId.optional().nullable(),
        name: shortText,
        external: z.boolean().default(false),
        corresponding: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(30),
  researchAreaIds: z.array(docId).max(6).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  featured: z.boolean().default(false),
  mrslAffiliated: z.boolean().default(true),
});
export type PaperInput = z.infer<typeof paperInput>;

export const paperPublicSchema = paperSchema.omit({
  searchTokens: true,
  titleLower: true,
  tenantId: true,
  createdBy: true,
  pdfPath: true,
});
export type PaperPublic = z.infer<typeof paperPublicSchema> & { hasPdf: boolean };
