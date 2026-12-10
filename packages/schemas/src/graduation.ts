import { z } from "zod";

import {
  DEFAULT_TENANT_ID,
  docId,
  isoDate,
  MAX_YEAR,
  MIN_YEAR,
  shortText,
  slug,
  yearSchema,
} from "./common";

/** Standard undergraduate EEE program duration used for auto-calculating expected graduation. */
export const DEFAULT_PROGRAM_YEARS = 4;

/** Maximum number of years a student may request to extend their graduation year per request. */
export const MAX_EXTENSION_YEARS = 3;

/**
 * Fixed safety pause (in days after Jan 1 of `graduationYear + 1`) during which an active
 * pending year-gap extension request holds off automatic alumni transition.
 * Anchored to the calendar cutoff rather than `request.createdAt` so re-submissions can
 * never reset the clock.
 */
export const EXTENSION_GRACE_PAUSE_DAYS = 60;

/** Earliest admission year accepted when auto-parsing a Student ID prefix. */
export const MIN_AUTO_PARSE_ADMISSION_YEAR = 1995;

const DAY_MS = 86_400_000;

export const graduationRequestKind = z.enum(["upgrade", "extend"]);
export type GraduationRequestKind = z.infer<typeof graduationRequestKind>;

export const graduationRequestStatus = z.enum([
  "pending",
  "approved",
  "rejected",
  "auto_completed",
]);
export type GraduationRequestStatus = z.infer<typeof graduationRequestStatus>;

export const FINAL_SEMESTERS = ["Spring", "Summer", "Autumn", "Fall"] as const;
export type FinalSemesterTerm = (typeof FINAL_SEMESTERS)[number];

export const finalSemesterSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^(${FINAL_SEMESTERS.join("|")})\\s+(19|20)\\d{2}$`),
    "Use format like Spring 2026 or Autumn 2026",
  );

/**
 * `graduationRequests/{personId}` — private collection holding student early-graduation
 * upgrades and year-gap extension requests. Completely isolated from `people` so private
 * reasons and review notes never appear in public directory DTOs.
 */
export const graduationRequestSchema = z.object({
  id: docId,
  tenantId: z.string().default(DEFAULT_TENANT_ID),
  personId: docId,
  personSlug: slug,
  personName: shortText,
  studentId: z.string().trim().max(40).nullable().default(null),
  batch: z.string().trim().max(20).nullable().default(null),
  /** The student's recorded `graduationYear` at the time the request was submitted. */
  currentGraduationYear: yearSchema,
  userUid: z.string().min(1),
  kind: graduationRequestKind,
  status: graduationRequestStatus,
  // Upgrade (non-image academic verification) fields
  finalSemester: finalSemesterSchema.nullable().default(null),
  thesisTitle: z.string().trim().max(200).nullable().default(null),
  supervisorName: z.string().trim().max(100).nullable().default(null),
  currentPosition: z.string().trim().max(160).nullable().default(null),
  currentOrganization: z.string().trim().max(160).nullable().default(null),
  declarationConfirmed: z.boolean().default(false),
  // Extension (year-gap) fields
  requestedGraduationYear: yearSchema.nullable().default(null),
  reason: z.string().trim().max(600).nullable().default(null),
  /** Sticky record of the graduation year whose extension was declined; preserved across later upgrade submissions. */
  rejectedExtensionYear: yearSchema.nullable().optional(),
  // Admin decision metadata
  reviewedBy: z.string().nullable().default(null),
  reviewedAt: isoDate.nullable().default(null),
  reviewNote: z.string().trim().max(400).nullable().default(null),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type GraduationRequest = z.infer<typeof graduationRequestSchema>;

/** Student input for requesting an early transition to Alumni (no certificate image required). */
export const graduationUpgradeInput = z
  .object({
    finalSemester: finalSemesterSchema,
    thesisTitle: z
      .string()
      .trim()
      .min(5, "Enter your thesis or final year project title")
      .max(200, "Keep the title under 200 characters"),
    supervisorName: z
      .string()
      .trim()
      .min(2, "Enter your supervisor's name")
      .max(100, "Keep the supervisor name under 100 characters"),
    currentPosition: z.string().trim().max(160).optional().or(z.literal("")),
    currentOrganization: z.string().trim().max(160).optional().or(z.literal("")),
    declarationConfirmed: z.literal(true, {
      message: "Confirm you have completed your degree requirements",
    }),
  })
  .strict();
export type GraduationUpgradeInput = z.infer<typeof graduationUpgradeInput>;

/** Student input for requesting a year-gap extension to their expected graduation year. */
export const graduationExtendInput = z
  .object({
    // Plain number (not coerce) — coerce makes Zod input `unknown` and breaks zodResolver/RHF.
    requestedGraduationYear: z.number().int().min(MIN_YEAR).max(MAX_YEAR),
    reason: z
      .string()
      .trim()
      .min(10, "Briefly explain the reason for your extension (at least 10 characters)")
      .max(600, "Keep your reason under 600 characters"),
  })
  .strict();
export type GraduationExtendInput = z.infer<typeof graduationExtendInput>;

/** Admin input for approving or rejecting a graduation request. */
export const graduationReviewDecisionInput = z
  .object({
    personId: docId,
    reviewNote: z.string().trim().max(400).optional().or(z.literal("")),
  })
  .strict();
export type GraduationReviewDecisionInput = z.infer<typeof graduationReviewDecisionInput>;

/** Current calendar year in `Asia/Dhaka` (UTC+6), used consistently by web & cron. */
export function getDhakaYear(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  return year ? Number(year) : now.getUTCFullYear();
}

/**
 * Fixed instant 60 Dhaka calendar days after `Jan 1 00:00:00+06:00` of `(graduationYear + 1)`.
 * Because `Asia/Dhaka` is permanently UTC+6 (no DST), `Jan 1 00:00+06:00` equals
 * `Date.UTC(graduationYear + 1, 0, 1, -6, 0, 0)`.
 */
export function getExtensionPauseDeadline(graduationYear: number): Date {
  const jan1DhakaMs = Date.UTC(graduationYear + 1, 0, 1, -6, 0, 0);
  return new Date(jan1DhakaMs + EXTENSION_GRACE_PAUSE_DAYS * DAY_MS);
}

/**
 * Extract an admission year from legacy ID formats only.
 * Canonical IDs (`E` + 6 digits, e.g. `E112233`) do not encode a year — returns `null`.
 * Older IIUC-style (`C221022`, `ET241322`) and hyphenated (`2019-1-60-042`) IDs still parse
 * when present in historical data. Out-of-range years return `null`.
 */
export function parseStudentIdAdmissionYear(
  studentId: string,
  currentYear: number = getDhakaYear(),
): number | null {
  const raw = studentId.trim();
  if (!raw) return null;
  // Canonical department IDs: E + 6 digits — no embedded admission year.
  if (/^E\d{6}$/i.test(raw)) return null;

  let year: number | null = null;
  const iiuc = /^[A-Za-z]{1,3}(\d{2})\d{3,}$/.exec(raw);
  if (iiuc?.[1]) {
    const yy = Number(iiuc[1]);
    year = yy >= 95 ? 1900 + yy : 2000 + yy;
  } else {
    const legacy = /^((?:19|20)\d{2})[-/]\d/.exec(raw);
    if (legacy?.[1]) year = Number(legacy[1]);
  }

  if (year === null) return null;
  if (year < MIN_AUTO_PARSE_ADMISSION_YEAR || year > currentYear + 1) return null;
  return year;
}

/**
 * Parse a 4-digit (`2022`) or 2-digit (`22`) batch/year string into a 4-digit calendar year.
 * Returns `null` for non-year cohort labels (e.g. `54th`) or out-of-range years.
 */
export function parseBatchYear(batch: string, maxYear: number = getDhakaYear() + 1): number | null {
  const raw = batch.trim();
  let year: number | null = null;
  if (/^(19|20)\d{2}$/.test(raw)) {
    year = Number(raw);
  } else if (/^\d{2}$/.test(raw)) {
    const yy = Number(raw);
    year = yy >= 95 ? 1900 + yy : 2000 + yy;
  }
  if (year === null || year < MIN_YEAR || year > maxYear) return null;
  return year;
}

function parseRawNumericYear(raw: string): number | null {
  if (/^\d{4}$/.test(raw)) return Number(raw);
  if (/^\d{2}$/.test(raw)) {
    const yy = Number(raw);
    return yy >= 95 ? 1900 + yy : 2000 + yy;
  }
  return null;
}

/**
 * Validate that a Student ID's embedded admission year matches the supplied Batch:
 * - For `student`: admission year from ID (e.g. `C221022` -> `2022`) must equal the parsed batch year.
 * - For `alumni`: graduation year in `requestedBatch` cannot precede the ID's admission year.
 */
export function validateStudentIdAndBatch(
  input: {
    requestedRole: "student" | "alumni";
    requestedStudentId?: string | null;
    requestedBatch?: string | null;
  },
  currentYear: number = getDhakaYear(),
): { ok: true } | { ok: false; message: string } {
  const studentId = input.requestedStudentId?.trim() ?? "";
  const batch = input.requestedBatch?.trim() ?? "";
  if (!studentId || !batch) return { ok: true };

  const idYear = parseStudentIdAdmissionYear(studentId, currentYear);
  if (idYear === null) return { ok: true };

  const numericBatchYear = parseRawNumericYear(batch);
  if (numericBatchYear === null) return { ok: true };

  if (input.requestedRole === "alumni") {
    if (numericBatchYear < idYear || numericBatchYear > MAX_YEAR) {
      return {
        ok: false,
        message: `Graduation year (${numericBatchYear}) cannot be earlier than ID batch ${idYear}.`,
      };
    }
    return { ok: true };
  }

  if (numericBatchYear !== idYear) {
    return {
      ok: false,
      message: `ID ${studentId.toUpperCase()} is batch ${idYear}, not ${batch}.`,
    };
  }
  return { ok: true };
}

/** Derive default expected graduation year (`batch + 4`) when `batch` is a 4-digit (or 2-digit) admission year. */
export function expectedGraduationFromBatch(
  batch: string,
  currentYear: number = getDhakaYear(),
): number | null {
  const year = parseBatchYear(batch, currentYear + 1);
  if (year === null) return null;
  return year + DEFAULT_PROGRAM_YEARS;
}

/**
 * Backend derivation of `requestedGraduationYear` from Student ID + Batch at sign-up / approval:
 * - For `student`: uses 4-digit/2-digit admission Batch + 4, falling back to the IIUC Student ID
 *   admission year (`C221022` -> 2022 + 4 = 2026) when Batch is a cohort number (e.g. `54th`).
 * - For `alumni`: treats a 4-digit year in `requestedBatch` directly as Graduation Year, falling
 *   back to Student ID admission year + 4.
 */
export function deriveGraduationYearFromSignUp(
  input: {
    requestedRole: "student" | "alumni";
    requestedStudentId?: string | null;
    requestedBatch?: string | null;
  },
  currentYear: number = getDhakaYear(),
): number | null {
  const batch = input.requestedBatch?.trim() ?? "";
  const idYear = input.requestedStudentId
    ? parseStudentIdAdmissionYear(input.requestedStudentId, currentYear)
    : null;

  if (input.requestedRole === "alumni") {
    if (/^(19|20)\d{2}$/.test(batch)) {
      const y = Number(batch);
      if (y >= MIN_YEAR && y <= MAX_YEAR) return y;
    }
    return idYear !== null ? idYear + DEFAULT_PROGRAM_YEARS : null;
  }

  const fromBatch = expectedGraduationFromBatch(batch, currentYear);
  if (fromBatch !== null) return fromBatch;
  return idYear !== null ? idYear + DEFAULT_PROGRAM_YEARS : null;
}

type PersonGraduationSlice = {
  type: string;
  graduationYear: number | null;
};

type RequestGraduationSlice = Pick<
  GraduationRequest,
  "kind" | "status" | "currentGraduationYear" | "rejectedExtensionYear"
>;

/** True when a student should see the graduation grace-window banner in `/portal`. */
export function isInGraduationGraceWindow(
  person: PersonGraduationSlice,
  now: Date = new Date(),
): boolean {
  return (
    person.type === "student" &&
    person.graduationYear !== null &&
    person.graduationYear <= getDhakaYear(now)
  );
}

/** True when a student's expected graduation year is strictly before the current Dhaka year. */
export function isOverdueForAlumniTransition(
  person: PersonGraduationSlice,
  now: Date = new Date(),
): boolean {
  return (
    person.type === "student" &&
    person.graduationYear !== null &&
    person.graduationYear < getDhakaYear(now)
  );
}

/**
 * True when an active pending year-gap extension request for the student's current
 * graduation year is still within the fixed 60-day safety pause window.
 */
export function isExtensionPauseActive(
  graduationYear: number,
  request: RequestGraduationSlice | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!request) return false;
  if (request.kind !== "extend" || request.status !== "pending") return false;
  if (request.currentGraduationYear !== graduationYear) return false;
  return now.getTime() < getExtensionPauseDeadline(graduationYear).getTime();
}

/**
 * Authoritative rule shared by the nightly Cloud Function and the manual Master Control
 * runner to decide whether a student should automatically transition to Alumni.
 */
export function shouldAutoTransitionStudent(
  person: PersonGraduationSlice,
  request: RequestGraduationSlice | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!isOverdueForAlumniTransition(person, now)) return false;
  if (person.graduationYear === null) return false;
  if (isExtensionPauseActive(person.graduationYear, request, now)) return false;
  return true;
}

/**
 * Validate whether a student may submit an `upgrade` or `extend` request right now.
 * Prevents premature submissions, duplicate pending requests, and post-rejection
 * extension re-submission loops.
 */
export function canSubmitGraduationRequest(
  person: PersonGraduationSlice,
  existing: RequestGraduationSlice | null | undefined,
  kind: GraduationRequestKind,
  now: Date = new Date(),
): { allowed: true } | { allowed: false; reason: string } {
  if (person.type !== "student") {
    return { allowed: false, reason: "Only current students can submit a graduation request." };
  }
  if (person.graduationYear === null) {
    return {
      allowed: false,
      reason: "Your profile does not have an expected graduation year yet. Contact the office.",
    };
  }
  const currentYear = getDhakaYear(now);
  if (person.graduationYear > currentYear) {
    return {
      allowed: false,
      reason: `Graduation options open in your expected graduation year (${person.graduationYear}).`,
    };
  }
  if (existing && existing.status === "pending") {
    return {
      allowed: false,
      reason: "You already have a graduation request pending department review.",
    };
  }
  if (
    kind === "extend" &&
    existing &&
    (existing.rejectedExtensionYear === person.graduationYear ||
      (existing.kind === "extend" &&
        existing.status === "rejected" &&
        existing.currentGraduationYear === person.graduationYear))
  ) {
    return {
      allowed: false,
      reason:
        "Your extension request for this graduation year was already reviewed. Contact the department office if your situation changed.",
    };
  }
  return { allowed: true };
}

/** Validate a requested extension target year relative to the student's current graduation year. */
export function validateExtensionTargetYear(
  currentGraduationYear: number,
  requestedGraduationYear: number,
  now: Date = new Date(),
): { ok: true } | { ok: false; message: string } {
  const minYear = Math.max(currentGraduationYear + 1, getDhakaYear(now));
  const maxYear = Math.max(currentGraduationYear, getDhakaYear(now)) + MAX_EXTENSION_YEARS;
  if (requestedGraduationYear < minYear) {
    return { ok: false, message: `New graduation year must be ${minYear} or later.` };
  }
  if (requestedGraduationYear > maxYear) {
    return {
      ok: false,
      message: `Extensions are capped at ${MAX_EXTENSION_YEARS} years (up to ${maxYear}). Contact the office for longer extensions.`,
    };
  }
  return { ok: true };
}
