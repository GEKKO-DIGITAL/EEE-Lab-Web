import { z } from "zod";

import { docId, email, isoDate, optionalStudentIdInput, yearSchema } from "./common";
import { validateStudentIdAndBatch } from "./graduation";

export const roleSchema = z.enum([
  "pending",
  "student",
  "alumni",
  "teacher",
  "admin",
  "superadmin",
  "masteradmin",
]);
export type RoleValue = z.infer<typeof roleSchema>;

export const userStatus = z.enum(["pending", "active", "suspended", "rejected"]);
export type UserStatus = z.infer<typeof userStatus>;

export const authProvider = z.enum(["password", "google"]);

export const registrationProofSchema = z.object({
  /** Private object path; never sent to the browser. */
  path: z.string().min(1),
  /** Sanitised original file name, shown to the reviewer. */
  name: z.string().min(1).max(120),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  size: z.number().int().min(1),
  uploadedAt: isoDate,
});
export type RegistrationProof = z.infer<typeof registrationProofSchema>;

/** `users/{uid}` — account record keyed by Firebase Auth UID. */
export const userSchema = z.object({
  uid: z.string().min(1),
  tenantId: z.string(),
  email,
  emailVerified: z.boolean().default(false),
  displayName: z.string().trim().min(1).max(120),
  photoURL: z.string().url().nullable().default(null),
  role: roleSchema,
  status: userStatus,
  personId: docId.nullable().default(null),
  providers: z.array(authProvider).default([]),
  /** What the user requested at sign-up (admin confirms or changes). */
  requestedRole: z.enum(["student", "alumni", "teacher"]).nullable().default(null),
  requestedStudentId: z.string().trim().max(40).nullable().default(null),
  requestedBatch: z.string().trim().max(20).nullable().default(null),
  requestedGraduationYear: yearSchema.nullable().default(null),
  note: z.string().trim().max(600).nullable().default(null),
  /** Optional proof of identity (ID card photo or PDF) for the reviewer; deleted once the request is decided. */
  proof: registrationProofSchema.nullable().default(null),
  /** Bumped to invalidate every session for this account. */
  sessionVersion: z.number().int().min(0).default(0),
  /** Set when an automated transition promoted `users.role` but Firebase Auth claims sync failed and must be retried. */
  authClaimsSyncPending: z.boolean().optional(),
  lastLoginAt: isoDate.nullable().default(null),
  approvedAt: isoDate.nullable().default(null),
  approvedBy: z.string().nullable().default(null),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type User = z.infer<typeof userSchema>;

export const signUpFields = z.object({
  displayName: z.string().trim().min(2).max(120),
  requestedRole: z.enum(["student", "alumni"]),
  /** Optional: lab members are matched by their registered email instead. Empty string = omitted. */
  requestedStudentId: optionalStudentIdInput,
  requestedBatch: z.string().trim().max(20).optional(),
  note: z.string().trim().max(600).optional(),
});

export const signUpInput = signUpFields.superRefine((val, ctx) => {
  const check = validateStudentIdAndBatch(val);
  if (!check.ok) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["requestedBatch"],
      message: check.message,
    });
  }
});
export type SignUpInput = z.infer<typeof signUpInput>;

/** Safe projection sent to the browser. Never includes uid-derived secrets. */
export const sessionUserSchema = z.object({
  uid: z.string(),
  email,
  displayName: z.string(),
  photoURL: z.string().nullable(),
  role: roleSchema,
  status: userStatus,
  personId: z.string().nullable(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/**
 * What the header needs to draw the account menu. Prefers the directory profile photo
 * (resolved URL) when provided; otherwise falls back to the auth provider picture
 * (e.g. Google) or a role-coloured glyph.
 */
export type ViewerChip = Pick<SessionUser, "displayName" | "email" | "role" | "photoURL">;
export function toViewerChip(v: SessionUser, opts?: { photoUrl?: string | null }): ViewerChip {
  return {
    displayName: v.displayName,
    email: v.email,
    role: v.role,
    photoURL: opts?.photoUrl ?? v.photoURL,
  };
}
