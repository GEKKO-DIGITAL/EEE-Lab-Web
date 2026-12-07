import { z } from "zod";

import {
  baseDoc,
  docId,
  isoDate,
  longText,
  mediumText,
  personRef,
  slug,
  storagePath,
  url,
  yearSchema,
} from "./common";
import { mediaIdSchema } from "./media";

export const projectType = z.enum(["project", "thesis", "capstone"]);
export type ProjectType = z.infer<typeof projectType>;

export const projectStatus = z.enum([
  "draft",
  "submitted",
  "changes_requested",
  "approved",
  "published",
  "rejected",
]);
export type ProjectStatus = z.infer<typeof projectStatus>;

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: "Draft",
  submitted: "Submitted",
  changes_requested: "Changes requested",
  approved: "Approved",
  published: "Published",
  rejected: "Not accepted",
};

/** `projects/{id}` */
export const projectSchema = baseDoc.extend({
  slug,
  title: z.string().trim().min(3).max(200),
  abstract: longText.nullable().default(null),
  summary: mediumText.nullable().default(null),
  type: projectType,
  year: yearSchema,
  students: z.array(personRef).min(1).max(6),
  studentIds: z.array(docId).default([]),
  supervisor: personRef.nullable().default(null),
  supervisorId: docId.nullable().default(null),
  researchAreaIds: z.array(docId).default([]),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  repoUrl: url.nullable().default(null),
  demoUrl: url.nullable().default(null),
  reportPath: storagePath.nullable().default(null),
  coverPath: storagePath.nullable().default(null),
  status: projectStatus.default("draft"),
  submittedAt: isoDate.nullable().default(null),
  reviewedAt: isoDate.nullable().default(null),
  reviewedBy: z.string().nullable().default(null),
  /** Visible to the student; detailed notes live in the private subdoc. */
  reviewSummary: mediumText.nullable().default(null),
  featured: z.boolean().default(false),
  searchTokens: z.array(z.string()).default([]),
});
export type Project = z.infer<typeof projectSchema>;

/** `projects/{id}/private/review` */
export const projectReviewNotesSchema = z.object({
  notes: z.array(
    z.object({
      by: z.string(),
      byName: z.string(),
      at: isoDate,
      text: z.string().max(4000),
      decision: z.enum(["approve", "changes", "reject", "comment"]),
    }),
  ),
});

export const projectInput = z.object({
  title: z.string().trim().min(3).max(200),
  summary: mediumText.optional().or(z.literal("")),
  abstract: longText.optional().or(z.literal("")),
  type: projectType,
  year: yearSchema,
  studentIds: z.array(docId).min(1).max(6),
  supervisorId: docId.optional().nullable(),
  researchAreaIds: z.array(docId).max(4).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  repoUrl: url.optional().or(z.literal("")),
  demoUrl: url.optional().or(z.literal("")),
  coverMediaId: mediaIdSchema.nullable().optional(),
});
export type ProjectInput = z.infer<typeof projectInput>;

export const projectReviewInput = z.object({
  decision: z.enum(["approve", "changes", "reject"]),
  text: z.string().trim().min(2).max(4000),
});
export type ProjectReviewInput = z.infer<typeof projectReviewInput>;

export type ProjectPublic = Omit<
  Project,
  "searchTokens" | "tenantId" | "createdBy" | "reportPath" | "coverPath" | "reviewedBy"
> & {
  coverUrl: string | null;
};
