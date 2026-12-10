import { z } from "zod";

/** Fixed tenant for this deployment; the field exists so the model is multi-tenant-ready. */
export const DEFAULT_TENANT_ID = "eee";

export const isoDate = z.string().datetime({ offset: true });

/** App-generated ids: nanoid(10) or slugs. Never Firebase UIDs for content docs. */
export const docId = z.string().min(3).max(64);

export const slug = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");

export const shortText = z.string().trim().min(1).max(160);
export const mediumText = z.string().trim().max(600);
export const longText = z.string().trim().max(20_000);
export const url = z
  .string()
  .trim()
  .url()
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), "URL must start with http:// or https://");
export const email = z.string().trim().toLowerCase().email().max(254);

/** Placeholder / example for student and alumni IDs in forms. */
export const STUDENT_ID_PLACEHOLDER = "E112233";

/** Plain-language validation copy for student/alumni ID fields. */
export const STUDENT_ID_FORMAT_MESSAGE = "Enter an ID like E112233 (E followed by 6 digits)";

/** Canonical student/alumni ID: leading E + exactly 6 digits (7 characters). */
export const STUDENT_ID_PATTERN = /^E\d{6}$/;

export function isStudentIdFormat(value: string): boolean {
  return STUDENT_ID_PATTERN.test(value.trim().toUpperCase());
}

/** Trim + uppercase; empty input stays `""`. Call at write boundaries (forms stay transform-free for RHF). */
export function normalizeStudentId(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * Optional student/alumni ID input: free-form string up to 40 characters (or empty string).
 * No format regex is enforced because student and alumni IDs vary across intakes and programs.
 * No `.transform()` here — ZodEffects break `zodResolver` / RHF input·output typing.
 * Persist with `normalizeStudentId` on the server (or before writing a Person doc).
 */
export const optionalStudentIdInput = z
  .string()
  .trim()
  .max(40, "Student ID must be 40 characters or fewer");

/** Storage object path (never a public URL); URLs are signed on the server. */
export const storagePath = z.string().min(1).max(500);

export const baseDoc = z.object({
  id: docId,
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  createdAt: isoDate,
  updatedAt: isoDate,
  createdBy: z.string().nullable().default(null),
});
export type BaseDoc = z.infer<typeof baseDoc>;

export const publishStatus = z.enum(["draft", "review", "published", "archived"]);
export type PublishStatus = z.infer<typeof publishStatus>;

/** A denormalised reference to a person embedded in other docs. */
export const personRef = z.object({
  personId: docId,
  name: shortText,
  slug: slug.optional(),
});
export type PersonRef = z.infer<typeof personRef>;

export const MIN_YEAR = 1950;
export const MAX_YEAR = 2100;
export const yearSchema = z.coerce.number<number>().int().min(MIN_YEAR).max(MAX_YEAR);

export const linksSchema = z
  .object({
    website: url.optional(),
    scholar: url.optional(),
    linkedin: url.optional(),
    facebook: url.optional(),
    github: url.optional(),
    orcid: url.optional(),
    researchgate: url.optional(),
    scopus: url.optional(),
    webofscience: url.optional(),
  })
  .partial();
export type Links = z.infer<typeof linksSchema>;
