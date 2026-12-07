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
export const url = z.string().url().max(500);
export const email = z.string().trim().toLowerCase().email().max(254);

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
export const yearSchema = z.coerce.number().int().min(MIN_YEAR).max(MAX_YEAR);

export const linksSchema = z
  .object({
    website: url.optional(),
    scholar: url.optional(),
    linkedin: url.optional(),
    github: url.optional(),
    orcid: url.optional(),
    researchgate: url.optional(),
    scopus: url.optional(),
    webofscience: url.optional(),
  })
  .partial();
export type Links = z.infer<typeof linksSchema>;
