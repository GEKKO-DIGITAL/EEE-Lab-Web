import { CheckCircle2, Inbox } from "lucide-react";

import type { SupervisorRequest } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GraduationBanner } from "@/features/graduation/components/graduation-banner";
import type { StudentGraduationRequestSummary } from "@/features/graduation/presenters";
import { SupervisorRequestCard } from "@/features/supervisor-requests/components/supervisor-request-card";
import { formatDate } from "@/lib/format";

type Props = {
  showSupervisor: boolean;
  supervisorRequest: SupervisorRequest | null;
  allocatedSupervisorName: string | null;
  showGraduation: boolean;
  inGraduationGrace: boolean;
  graduationYear: number | null;
  currentYear: number;
  graduationRequest: StudentGraduationRequestSummary | null;
};

/**
 * My Profile → Requests tab. Holds student workflow cards (supervisor, graduation)
 * for every status: pending, completed, cancelled/declined.
 */
export function ProfileRequestsPanel({
  showSupervisor,
  supervisorRequest,
  allocatedSupervisorName,
  showGraduation,
  inGraduationGrace,
  graduationYear,
  currentYear,
  graduationRequest,
}: Props) {
  const hasAny = showSupervisor || (showGraduation && graduationYear != null);

  if (!hasAny) {
    return (
      <EmptyState
        icon={Inbox}
        title="No requests for this account"
        description="Supervisor allocation and graduation requests appear here for student profiles. Staff and faculty manage other workflows elsewhere in the portal."
      />
    );
  }

  const graduationInteractive =
    showGraduation &&
    graduationYear != null &&
    (inGraduationGrace ||
      graduationRequest?.status === "pending" ||
      graduationRequest?.status === "rejected");
  const graduationHistoryOnly =
    showGraduation &&
    graduationYear != null &&
    !graduationInteractive &&
    graduationRequest != null &&
    (graduationRequest.status === "approved" || graduationRequest.status === "auto_completed");

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted-foreground text-xs">
        Track pending, completed, and cancelled requests in one place. Submitting a request here
        does not use the Save changes button.
      </p>
      {showSupervisor ? (
        <SupervisorRequestCard
          request={supervisorRequest}
          allocatedSupervisorName={allocatedSupervisorName}
        />
      ) : null}
      {graduationInteractive ? (
        <GraduationBanner
          graduationYear={graduationYear!}
          currentYear={currentYear}
          request={graduationRequest}
        />
      ) : null}
      {graduationHistoryOnly && graduationRequest ? (
        <Card>
          <CardHeader className="space-y-1.5 p-4 sm:p-6">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="size-4 shrink-0" />
              Graduation request
            </CardTitle>
            <CardDescription>
              {graduationRequest.kind === "upgrade"
                ? "Early Alumni upgrade"
                : `Year-gap extension to ${graduationRequest.requestedGraduationYear}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
            <div className="bg-success/10 text-success flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">
                  {graduationRequest.status === "auto_completed"
                    ? "Completed automatically"
                    : "Completed"}
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  Submitted {formatDate(graduationRequest.createdAt)}.
                  {graduationRequest.reviewNote ? ` Note: “${graduationRequest.reviewNote}”` : null}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function countPendingProfileRequests(opts: {
  supervisorRequest: SupervisorRequest | null;
  graduationRequest: StudentGraduationRequestSummary | null;
  showSupervisor: boolean;
  showGraduation: boolean;
}): number {
  let n = 0;
  if (opts.showSupervisor && opts.supervisorRequest?.status === "pending") n += 1;
  if (opts.showGraduation && opts.graduationRequest?.status === "pending") n += 1;
  return n;
}
