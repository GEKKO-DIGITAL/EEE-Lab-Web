import { profileKindOf } from "@/components/eee/profile-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, UserRound } from "lucide-react";

import { atLeast, isStaff } from "@eee/rbac";
import { getDhakaYear, isInGraduationGraceWindow } from "@eee/schemas";

import { PersonChip, personSubtitle } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { GraduationBanner } from "@/features/graduation/components/graduation-banner";
import { getGraduationRequest } from "@/features/graduation/graduation.repo";
import { toGraduationRequestSummary } from "@/features/graduation/presenters";
import { ProfileForm } from "@/features/people/components/profile-form";
import { getPersonById, getPrivateContact, toMember } from "@/features/people/people.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requireMember();
  const person = user.personId ? await getPersonById(user.personId) : null;

  if (!person) {
    const staff = isStaff(user.role);
    const canManageAccounts = atLeast(user.role, "superadmin");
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
  const [me, contact, graduationRequest] = await Promise.all([
    toMember(person),
    getPrivateContact(person.id),
    showGraduationBanner ? getGraduationRequest(person.id) : Promise.resolve(null),
  ]);
  const currentYear = getDhakaYear();

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My profile"
        description="What people see on your public page, plus private contact details for the office."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/people/${me.slug}`} target="_blank">
              <ExternalLink className="size-4" />{" "}
              {person.visibility === "hidden" ? "Preview public page" : "View public page"}
            </Link>
          </Button>
        }
      />
      <div className="bg-card flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
        <PersonChip
          name={me.fullName}
          slug={me.slug}
          kind={profileKindOf(me.type)}
          sub={personSubtitle(me)}
        />
        <dl className="num text-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-xs">
          {me.studentId ? (
            <div>
              <dt className="inline">Student ID </dt>
              <dd className="text-foreground inline font-medium">{me.studentId}</dd>
            </div>
          ) : null}
          {me.batch ? (
            <div>
              <dt className="inline">Batch </dt>
              <dd className="text-foreground inline font-medium">{me.batch}</dd>
            </div>
          ) : null}
          {me.graduationYear ? (
            <div>
              <dt className="inline">
                {me.type === "alumni" ? "Graduated " : "Expected graduation "}
              </dt>
              <dd className="text-foreground inline font-medium">{me.graduationYear}</dd>
            </div>
          ) : null}
          <div>
            <dt className="inline">Visibility </dt>
            <dd className="text-foreground inline font-medium capitalize">{person.visibility}</dd>
          </div>
        </dl>
      </div>
      <p className="text-muted-foreground text-xs">
        Name, student ID, batch, graduation year and photo are maintained by the department office.
        Ask them if something needs correcting.
      </p>
      {showGraduationBanner && person.graduationYear ? (
        <GraduationBanner
          graduationYear={person.graduationYear}
          currentYear={currentYear}
          request={toGraduationRequestSummary(graduationRequest)}
        />
      ) : null}
      <ProfileForm person={me} contact={contact} />
    </div>
  );
}
