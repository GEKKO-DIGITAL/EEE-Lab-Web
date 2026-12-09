import { z } from "zod";

import { DEFAULT_TENANT_ID, docId, isoDate, shortText, slug } from "./common";

/**
 * `supervisorRequests/{personId}` — private student requests for supervisor allocation.
 * Isolated from `people` so request notes never appear on public profiles.
 */
export const supervisorRequestStatus = z.enum(["pending", "approved", "rejected", "cancelled"]);
export type SupervisorRequestStatus = z.infer<typeof supervisorRequestStatus>;

export const supervisorRequestSchema = z.object({
  id: docId,
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  personId: docId,
  personSlug: slug,
  personName: shortText,
  studentId: z.string().trim().max(40).nullable().default(null),
  batch: z.string().trim().max(20).nullable().default(null),
  userUid: z.string().min(1),
  status: supervisorRequestStatus,
  /** Formal request body from the student. */
  message: z.string().trim().min(20).max(600),
  /** Optional preferred supervisor (Faculty / teacher person). */
  preferredSupervisorId: docId.nullable().default(null),
  preferredSupervisorName: shortText.nullable().default(null),
  /** Filled when an admin allocates / approves. */
  allocatedSupervisorId: docId.nullable().default(null),
  allocatedSupervisorName: shortText.nullable().default(null),
  reviewedBy: z.string().nullable().default(null),
  reviewedAt: isoDate.nullable().default(null),
  reviewNote: z.string().trim().max(400).nullable().default(null),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type SupervisorRequest = z.infer<typeof supervisorRequestSchema>;

export const supervisorRequestInput = z.object({
  message: z
    .string()
    .trim()
    .min(20, "Write at least a short formal request (20 characters).")
    .max(600),
  preferredSupervisorId: docId.optional().nullable(),
});
export type SupervisorRequestInput = z.infer<typeof supervisorRequestInput>;

export const allocateSupervisorInput = z.object({
  personId: docId,
  supervisorPersonId: docId,
  note: z.string().trim().max(400).optional().nullable(),
});
export type AllocateSupervisorInput = z.infer<typeof allocateSupervisorInput>;

export const reviewSupervisorRequestInput = z.object({
  personId: docId,
  decision: z.enum(["approve", "reject"]),
  /** Required when approving; ignored on reject if preferred was set (admin may override). */
  supervisorPersonId: docId.optional().nullable(),
  note: z.string().trim().max(400).optional().nullable(),
});
export type ReviewSupervisorRequestInput = z.infer<typeof reviewSupervisorRequestInput>;

export const clearSupervisorAllocationInput = z.object({
  personId: docId,
  note: z.string().trim().max(400).optional().nullable(),
});
export type ClearSupervisorAllocationInput = z.infer<typeof clearSupervisorAllocationInput>;
