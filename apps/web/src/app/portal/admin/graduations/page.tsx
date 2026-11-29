import type { Metadata } from "next";

import type { GraduationRequest } from "@eee/schemas";

import { PortalPageHeader } from "@/components/shared/portal-page";
import {
  GraduationQueue,
  type AdminGraduationRow,
} from "@/features/graduation/components/graduation-queue";
import { listGraduationRequests } from "@/features/graduation/graduation.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Graduation requests" };

function toRow(r: GraduationRequest): AdminGraduationRow {
  return {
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

export default async function GraduationsAdminPage() {
  await requirePermission("registrations:review");
  const all = await listGraduationRequests(undefined, 200);
  const pendingRows = all.filter((r) => r.status === "pending").map(toRow);
  const historyRows = all.filter((r) => r.status !== "pending").map(toRow);

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="Graduation requests"
        description="Review early Alumni upgrade requests and year-gap extensions. Graduating students without an extension transition automatically via the scheduled job."
      />
      <GraduationQueue pendingRows={pendingRows} historyRows={historyRows} />
    </div>
  );
}
