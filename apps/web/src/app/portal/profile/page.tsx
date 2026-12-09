import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, SlidersHorizontal, UserRound } from "lucide-react";

import { can, isStaff } from "@eee/rbac";
import { getDhakaYear, isInGraduationGraceWindow } from "@eee/schemas";

import { personSubtitle } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { GraduationBanner } from "@/features/graduation/components/graduation-banner";
import { getGraduationRequest } from "@/features/graduation/graduation.repo";
import { toGraduationRequestSummary } from "@/features/graduation/presenters";
import { ProfileAvatarEditor } from "@/features/people/components/profile-avatar-editor";
import { ProfileForm } from "@/features/people/components/profile-form";
import { getPersonById, getPrivateContact, toMember } from "@/features/people/people.repo";
import { SupervisorRequestCard } from "@/features/supervisor-requests/components/supervisor-request-card";
import { getSupervisorRequest } from "@/features/supervisor-requests/supervisor-requests.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requireMember();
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
      </div>
    );
  }

  const showGraduationBanner = user.role === "student" && isInGraduationGraceWindow(person);
  const showSupervisorCard = user.role === "student" && person.type === "student";
  const [me, contact, graduationRequest, supervisorRequest, allocatedSupervisor] =
    await Promise.all([
      toMember(person),
      getPrivateContact(person.id),
      showGraduationBanner ? getGraduationRequest(person.id) : Promise.resolve(null),
      showSupervisorCard ? getSupervisorRequest(person.id) : Promise.resolve(null),
      person.supervisorPersonId ? getPersonById(person.supervisorPersonId) : Promise.resolve(null),
    ]);
  const currentYear = getDhakaYear();

  const staff = isStaff(user.role);
  const canEditFullProfile = can(user.role, "people:edit");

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
          ? "Use the pencil on your photo to change it, edit your public bio and links below, or open Full profile editor for designation, leadership message, and research areas."
          : "Name, student ID, batch and graduation year are maintained by the department office. Use the pencil on your photo to change it; edit the fields below yourself."}
      </p>
      {showGraduationBanner && person.graduationYear ? (
        <GraduationBanner
          graduationYear={person.graduationYear}
          currentYear={currentYear}
          request={toGraduationRequestSummary(graduationRequest)}
        />
      ) : null}
      {showSupervisorCard ? (
        <SupervisorRequestCard
          request={supervisorRequest}
          allocatedSupervisorName={allocatedSupervisor?.fullName ?? null}
        />
      ) : null}
      <ProfileForm person={me} contact={contact} />
    </div>
  );
}
