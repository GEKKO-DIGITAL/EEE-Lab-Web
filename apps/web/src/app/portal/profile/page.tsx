import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, SlidersHorizontal, UserRound } from "lucide-react";

import { can, isStaff } from "@eee/rbac";
import { getDhakaYear, isInGraduationGraceWindow } from "@eee/schemas";

import { personSubtitle } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { ChangePasswordSection } from "@/features/auth/components/change-password-section";
import {
  getGraduationRequest,
  listGraduationRequestsPage,
} from "@/features/graduation/graduation.repo";
import { toGraduationRequestSummary } from "@/features/graduation/presenters";
import { listPapersByAuthor } from "@/features/papers/papers.repo";
import { ProfileAvatarEditor } from "@/features/people/components/profile-avatar-editor";
import { ProfileForm } from "@/features/people/components/profile-form";
import {
  ProfilePendingApprovalsPanel,
  type PendingApprovalRow,
} from "@/features/people/components/profile-pending-approvals-panel";
import {
  countPendingProfileRequests,
  ProfileRequestsPanel,
} from "@/features/people/components/profile-requests-panel";
import { getPersonById, getPrivateContact, toMember } from "@/features/people/people.repo";
import {
  getSupervisorRequest,
  listPendingSupervisorRequests,
} from "@/features/supervisor-requests/supervisor-requests.repo";
import { listResearchAreas } from "@/features/research/research.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requireMember();
  const hasPasswordProvider = user.providers.includes("password");
  const person = user.personId ? await getPersonById(user.personId) : null;

  if (!person) {
    const staff = isStaff(user.role);
    const canManageAccounts = can(user.role, "accounts:view");
    return (
      <div className="flex flex-col gap-6">
        <PortalPageHeader
          title="My profile"
          description={
            staff
              ? "Manage your public directory page if your staff account is linked to a lab profile."
              : undefined
          }
        />
        <EmptyState
          icon={UserRound}
          title={
            staff
              ? "Staff account — no directory profile linked"
              : "No directory profile linked yet"
          }
          description={
            staff
              ? "Staff accounts don't need a public directory profile to manage the portal. If you are also a faculty or lab member, link your account to your People entry to edit your public page here."
              : "Your account is approved, but it isn't connected to a directory entry. The department office links profiles during approval — if this looks wrong, contact the office."
          }
          action={
            staff ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={canManageAccounts ? "/portal/admin/accounts" : "/portal/admin/people"}>
                  {canManageAccounts ? "Open Accounts & roles" : "Open People directory"}
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link href="/contact">Contact the office</Link>
              </Button>
            )
          }
        />
        <ChangePasswordSection hasPasswordProvider={hasPasswordProvider} />
      </div>
    );
  }

  const staff = isStaff(user.role);
  const canEditFullProfile = can(user.role, "people:edit");
  const canReviewGraduations = can(user.role, "registrations:review");
  const showPendingApprovals = canEditFullProfile || canReviewGraduations;
  const showSupervisor = user.role === "student" && person.type === "student";

  const [
    me,
    contact,
    graduationRequest,
    supervisorRequest,
    allocatedSupervisor,
    pendingApprovals,
    linkedPapers,
    researchAreas,
  ] = await Promise.all([
    toMember(person),
    getPrivateContact(person.id),
    showSupervisor ? getGraduationRequest(person.id) : Promise.resolve(null),
    showSupervisor ? getSupervisorRequest(person.id) : Promise.resolve(null),
    person.supervisorPersonId ? getPersonById(person.supervisorPersonId) : Promise.resolve(null),
    showPendingApprovals
      ? loadPendingApprovals({
          includeSupervisor: canEditFullProfile,
          includeGraduations: canReviewGraduations,
        })
      : Promise.resolve([] as PendingApprovalRow[]),
    listPapersByAuthor(person.id, 50).catch((err) => {
      console.error("[portal/profile] failed to load linked papers", err);
      return [];
    }),
    listResearchAreas().catch((err) => {
      console.error("[portal/profile] failed to load research areas", err);
      return [];
    }),
  ]);
  const currentYear = getDhakaYear();
  const graduationSummary = toGraduationRequestSummary(graduationRequest);
  const inGraduationGrace = showSupervisor && isInGraduationGraceWindow(person);
  const showGraduationCard =
    showSupervisor &&
    person.graduationYear != null &&
    (inGraduationGrace || graduationSummary != null);

  const pendingRequestCount = showPendingApprovals
    ? pendingApprovals.length
    : countPendingProfileRequests({
        supervisorRequest,
        graduationRequest: graduationSummary,
        showSupervisor,
        showGraduation: showGraduationCard,
      });

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My profile"
        description="What people see on your public page, plus private contact details for the office."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canEditFullProfile ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/portal/admin/people/${person.id}`}>
                  <SlidersHorizontal className="size-4" /> Full profile editor
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link href={`/people/${me.slug}`} target="_blank">
                <ExternalLink className="size-4" />{" "}
                {person.visibility === "hidden" ? "Preview public page" : "View public page"}
              </Link>
            </Button>
          </div>
        }
      />
      <div className="bg-card flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-w-0">
          <ProfileAvatarEditor person={me} />
          <p className="text-muted-foreground mt-2 text-xs">{personSubtitle(me)}</p>
        </div>
        <dl className="num text-muted-foreground grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:flex sm:flex-wrap">
          {me.studentId ? (
            <div className="min-w-0">
              <dt className="inline">Student ID </dt>
              <dd className="text-foreground inline font-medium">{me.studentId}</dd>
            </div>
          ) : null}
          {me.batch ? (
            <div className="min-w-0">
              <dt className="inline">Batch </dt>
              <dd className="text-foreground inline font-medium">{me.batch}</dd>
            </div>
          ) : null}
          {me.graduationYear ? (
            <div className="min-w-0">
              <dt className="inline">
                {me.type === "alumni" ? "Graduated " : "Expected graduation "}
              </dt>
              <dd className="text-foreground inline font-medium">{me.graduationYear}</dd>
            </div>
          ) : null}
          {allocatedSupervisor ? (
            <div className="min-w-0">
              <dt className="inline">Supervisor </dt>
              <dd className="text-foreground inline break-words font-medium">
                <Link
                  href={`/people/${allocatedSupervisor.slug}`}
                  className="text-primary hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {allocatedSupervisor.fullName}
                </Link>
              </dd>
            </div>
          ) : null}
          <div className="min-w-0">
            <dt className="inline">Visibility </dt>
            <dd className="text-foreground inline font-medium capitalize">{person.visibility}</dd>
          </div>
        </dl>
      </div>
      <p className="text-muted-foreground text-xs">
        {staff
          ? "Photo and CV save as soon as you change them. Edit bio, academic lists, and links in the tabs below, then use Save changes. Pending Approvals lists student and alumni requests waiting for a decision."
          : "Name, student ID, batch and graduation year are maintained by the department office. Photo and CV save immediately; use the tabs below and Save changes for everything else. Supervisor and graduation requests live under Requests."}
      </p>
      <ProfileForm
        person={me}
        contact={contact}
        linkedPapers={linkedPapers}
        areas={researchAreas.map((a) => ({ id: a.id, name: a.name }))}
        hasPasswordProvider={hasPasswordProvider}
        pendingRequestCount={pendingRequestCount}
        requestsTabLabel={showPendingApprovals ? "Pending Approvals" : "Requests"}
        requests={
          showPendingApprovals ? (
            <ProfilePendingApprovalsPanel rows={pendingApprovals} />
          ) : (
            <ProfileRequestsPanel
              showSupervisor={showSupervisor}
              supervisorRequest={supervisorRequest}
              allocatedSupervisorName={allocatedSupervisor?.fullName ?? null}
              showGraduation={showGraduationCard}
              inGraduationGrace={inGraduationGrace}
              graduationYear={person.graduationYear}
              currentYear={currentYear}
              graduationRequest={graduationSummary}
            />
          )
        }
      />
    </div>
  );
}

async function loadPendingApprovals({
  includeSupervisor,
  includeGraduations,
}: {
  includeSupervisor: boolean;
  includeGraduations: boolean;
}): Promise<PendingApprovalRow[]> {
  const [supervisorRows, graduationPage] = await Promise.all([
    includeSupervisor
      ? listPendingSupervisorRequests(25).catch((err) => {
          console.error("[portal/profile] failed to load pending supervisor requests", err);
          return [];
        })
      : Promise.resolve([]),
    includeGraduations
      ? listGraduationRequestsPage({ status: "pending", limit: 25 }).catch((err) => {
          console.error("[portal/profile] failed to load pending graduation requests", err);
          return { items: [], nextCursor: null };
        })
      : Promise.resolve({ items: [], nextCursor: null }),
  ]);

  const rows: PendingApprovalRow[] = [];

  for (const r of supervisorRows) {
    rows.push({
      id: `supervisor:${r.personId}`,
      kind: "supervisor",
      personName: r.personName,
      personSlug: r.personSlug,
      reviewHref: `/portal/admin/people/${r.personId}`,
      studentId: r.studentId,
      batch: r.batch,
      summary: r.preferredSupervisorName
        ? `Prefers ${r.preferredSupervisorName}`
        : "No preferred supervisor named",
      detail: r.message,
      meta: null,
      createdAt: r.createdAt,
    });
  }

  for (const r of graduationPage.items) {
    rows.push({
      id: `graduation:${r.personId}`,
      kind: r.kind === "upgrade" ? "graduation-upgrade" : "graduation-extend",
      personName: r.personName,
      personSlug: r.personSlug,
      reviewHref: "/portal/admin/graduations",
      studentId: r.studentId,
      batch: r.batch,
      summary:
        r.kind === "upgrade"
          ? `Early upgrade${r.finalSemester ? ` · ${r.finalSemester}` : ""}`
          : `Extend expected year to ${r.requestedGraduationYear}`,
      detail: r.reason,
      meta:
        [
          r.thesisTitle ? `Thesis: ${r.thesisTitle}` : null,
          r.supervisorName ? `Supervisor: ${r.supervisorName}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || null,
      createdAt: r.createdAt,
    });
  }

  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return rows;
}
