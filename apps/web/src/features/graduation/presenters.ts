import type {
  GraduationRequest,
  GraduationRequestKind,
  GraduationRequestStatus,
} from "@eee/schemas";

export type StudentGraduationRequestSummary = {
  kind: GraduationRequestKind;
  status: GraduationRequestStatus;
  currentGraduationYear: number;
  rejectedExtensionYear: number | null;
  finalSemester: string | null;
  thesisTitle: string | null;
  requestedGraduationYear: number | null;
  reviewNote: string | null;
  createdAt: string;
};

export function toGraduationRequestSummary(
  req: GraduationRequest | null | undefined,
): StudentGraduationRequestSummary | null {
  if (!req) return null;
  return {
    kind: req.kind,
    status: req.status,
    currentGraduationYear: req.currentGraduationYear,
    rejectedExtensionYear: req.rejectedExtensionYear ?? null,
    finalSemester: req.finalSemester,
    thesisTitle: req.thesisTitle,
    requestedGraduationYear: req.requestedGraduationYear,
    reviewNote: req.reviewNote,
    createdAt: req.createdAt,
  };
}

export type AdminGraduationRow = {
  id: string;
  personId: string;
  personSlug: string;
  personName: string;
  studentId: string | null;
  batch: string | null;
  currentGraduationYear: number;
  kind: GraduationRequestKind;
  status: GraduationRequestStatus;
  finalSemester: string | null;
  thesisTitle: string | null;
  supervisorName: string | null;
  currentPosition: string | null;
  currentOrganization: string | null;
  requestedGraduationYear: number | null;
  reason: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export function toAdminGraduationRow(r: GraduationRequest): AdminGraduationRow {
  return {
    id: r.personId,
    personId: r.personId,
    personSlug: r.personSlug,
    personName: r.personName,
    studentId: r.studentId,
    batch: r.batch,
    currentGraduationYear: r.currentGraduationYear,
    kind: r.kind,
    status: r.status,
    finalSemester: r.finalSemester,
    thesisTitle: r.thesisTitle,
    supervisorName: r.supervisorName,
    currentPosition: r.currentPosition,
    currentOrganization: r.currentOrganization,
    requestedGraduationYear: r.requestedGraduationYear,
    reason: r.reason,
    reviewNote: r.reviewNote,
    createdAt: r.createdAt,
    reviewedAt: r.reviewedAt,
  };
}
