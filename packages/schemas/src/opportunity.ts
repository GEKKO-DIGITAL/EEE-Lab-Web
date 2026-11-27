import { z } from "zod";

import { baseDoc, isoDate, longText, mediumText, personRef, url } from "./common";

export const opportunityKind = z.enum([
  "job",
  "internship",
  "scholarship",
  "fellowship",
  "research",
]);
export type OpportunityKind = z.infer<typeof opportunityKind>;

export const OPPORTUNITY_KIND_LABEL: Record<OpportunityKind, string> = {
  job: "Job",
  internship: "Internship",
  scholarship: "Scholarship",
  fellowship: "Fellowship",
  research: "Research position",
};

export const opportunityStatus = z.enum(["review", "published", "closed", "rejected"]);
export type OpportunityStatus = z.infer<typeof opportunityStatus>;

/** `opportunities/{id}` */
export const opportunitySchema = baseDoc.extend({
  title: z.string().trim().min(3).max(160),
  organization: z.string().trim().min(2).max(160),
  kind: opportunityKind,
  location: z.string().trim().max(120).nullable().default(null),
  isRemote: z.boolean().default(false),
  summary: mediumText.nullable().default(null),
  description: longText.default(""),
  applyUrl: url.nullable().default(null),
  applyEmail: z.string().email().nullable().default(null),
  deadline: isoDate.nullable().default(null),
  postedBy: personRef.nullable().default(null),
  postedByUid: z.string().nullable().default(null),
  status: opportunityStatus.default("review"),
  applicantCount: z.number().int().min(0).default(0),
  searchTokens: z.array(z.string()).default([]),
});
export type Opportunity = z.infer<typeof opportunitySchema>;

/** `opportunities/{id}/applications/{uid}` */
export const opportunityApplicationSchema = z.object({
  uid: z.string(),
  personId: z.string().nullable(),
  name: z.string(),
  email: z.string(),
  message: z.string().max(2000).nullable(),
  cvPath: z.string().nullable(),
  appliedAt: isoDate,
});
export type OpportunityApplication = z.infer<typeof opportunityApplicationSchema>;

export const opportunityInput = z.object({
  title: z.string().trim().min(3).max(160),
  organization: z.string().trim().min(2).max(160),
  kind: opportunityKind,
  location: z.string().trim().max(120).optional().or(z.literal("")),
  isRemote: z.boolean().default(false),
  summary: mediumText.optional().or(z.literal("")),
  description: longText.default(""),
  applyUrl: url.optional().or(z.literal("")),
  applyEmail: z.string().email().optional().or(z.literal("")),
  deadline: isoDate.optional().nullable(),
});
export type OpportunityInput = z.infer<typeof opportunityInput>;

export const opportunityApplyInput = z.object({
  message: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type OpportunityPublic = Omit<
  Opportunity,
  "searchTokens" | "tenantId" | "createdBy" | "postedByUid"
>;
