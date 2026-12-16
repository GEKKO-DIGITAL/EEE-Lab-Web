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

/**
 * Scopus journal quartile (CiteScore / SJR), or `scopus` for indexed without a quartile.
 * Stored in the `quartile` field of papers and profile publications.
 */
export const paperQuartile = z.enum(["Q1", "Q2", "Q3", "Q4", "scopus"]);
export type PaperQuartile = z.infer<typeof paperQuartile>;

/** ISI / Web of Science (Clarivate JCR) journal quartile. Stored in `isiQuartile`. */
export const isiQuartile = z.enum(["Q1", "Q2", "Q3", "Q4"]);
export type IsiQuartile = z.infer<typeof isiQuartile>;

export const ISI_QUARTILE_LABEL: Record<IsiQuartile, string> = {
  Q1: "ISI Q1",
  Q2: "ISI Q2",
  Q3: "ISI Q3",
  Q4: "ISI Q4",
};

export const PAPER_QUARTILE_LABEL: Record<PaperQuartile, string> = {
  Q1: "Scopus Q1",
  Q2: "Scopus Q2",
  Q3: "Scopus Q3",
  Q4: "Scopus Q4",
  scopus: "Scopus",
};

export const paperAuthor = personRef.partial({ personId: true, slug: true }).extend({
  order: z.number().int().min(0),
  external: z.boolean().default(false),
  corresponding: z.boolean().default(false),
});
export type PaperAuthor = z.infer<typeof paperAuthor>;

/** Normalize a DOI or DOI URL (e.g. `https://doi.org/10.1016/...`) to lowercase canonical form. */
export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .replace(/[.,;)\]]+$/, "")
    .trim();
  if (!cleaned || cleaned.length > 120) return null;
  if (!/^10\.\d{4,9}\/[^\s]+$/i.test(cleaned)) return null;
  return cleaned.toLowerCase();
}

/** Whether a paper should be shown on `personId`'s public profile (legacy docs default to true). */
export function isPaperOnAuthorProfile(
  paper: Pick<Paper, "authorIds" | "profileAuthorIds">,
  personId: string,
): boolean {
  if (!paper.authorIds.includes(personId)) return false;
  if (paper.profileAuthorIds === undefined) return true;
  return paper.profileAuthorIds.includes(personId);
}

/** `papers/{id}` */
export const paperSchema = baseDoc.extend({
  title: z.string().trim().min(3).max(300),
  titleLower: z.string(),
  abstract: longText.nullable().default(null),
  year: yearSchema,
  venue: z.string().trim().max(200).nullable().default(null),
  type: paperType,
  /** Optional Scopus journal quartile (Q1–Q4) or plain Scopus indexing. */
  quartile: paperQuartile.nullable().optional(),
  /** Optional ISI / Web of Science journal quartile (Q1–Q4). Independent of `quartile`. */
  isiQuartile: isiQuartile.nullable().optional(),
  doi: z.string().trim().max(120).nullable().default(null),
  /** Lowercased canonical DOI (`10.xxxx/...`) for single-field duplicate checks. */
  doiNormalized: z.string().trim().max(120).nullable().optional(),
  externalUrl: url.nullable().default(null),
  pdfPath: storagePath.nullable().default(null),
  authors: z.array(paperAuthor).min(1).max(30),
  authorIds: z.array(docId).default([]),
  /** Subset of `authorIds` who chose to show this paper on their public profile. Undefined = legacy (all `authorIds`). */
  profileAuthorIds: z.array(docId).optional(),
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
  quartile: paperQuartile.nullable().optional(),
  isiQuartile: isiQuartile.nullable().optional(),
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
  doiNormalized: true,
  profileAuthorIds: true,
});
export type PaperPublic = z.infer<typeof paperPublicSchema> & { hasPdf: boolean };
