import { profileKindOf } from "@/components/eee/profile-icon";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, UserRound } from "lucide-react";

import { PersonChip, personSubtitle } from "@/components/cards/person-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { Button } from "@/components/ui/button";
import { ProfileForm } from "@/features/people/components/profile-form";
import { getPersonById, getPrivateContact, toMember } from "@/features/people/people.repo";
import { requireMember } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requireMember();
  const person = user.personId ? await getPersonById(user.personId) : null;

  if (!person) {
    return (
      <div className="flex flex-col gap-6">
        <PortalPageHeader title="My profile" />
        <EmptyState
          icon={UserRound}
          title="No directory profile linked yet"
          description="Your account is approved, but it isn't connected to a directory entry. The department office links profiles during approval — if this looks wrong, contact the office."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link href="/contact">Contact the office</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const [me, contact] = await Promise.all([toMember(person), getPrivateContact(person.id)]);

  return (
    <div className="flex flex-col gap-6">
      <PortalPageHeader
        title="My profile"
        description="What people see on your public page, plus private contact details for the office."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href={`/people/${me.slug}`} target="_blank">
              <ExternalLink className="size-4" /> View public page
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
          <div>
            <dt className="inline">Visibility </dt>
            <dd className="text-foreground inline font-medium capitalize">{person.visibility}</dd>
          </div>
        </dl>
      </div>
      <p className="text-muted-foreground text-xs">
        Name, student ID, batch and photo are maintained by the department office. Ask them if
        something needs correcting.
      </p>
      <ProfileForm person={me} contact={contact} />
    </div>
  );
}
