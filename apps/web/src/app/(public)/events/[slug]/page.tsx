import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { isMember } from "@eee/rbac";

import { Button } from "@/components/ui/button";
import { audienceAllows } from "@/features/events/audience";
import { EventDetail } from "@/features/events/components/event-detail";
import { RegisterButton } from "@/features/events/components/register-button";
import { getEventBySlug, getRegistration, toEventPublic } from "@/features/events/events.repo";
import { getPeopleByIds, toPublic } from "@/features/people/people.repo";
import { getViewer } from "@/lib/auth/session";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e || e.status !== "published") notFound();
  return { title: e.title, description: e.summary ?? undefined };
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const raw = await getEventBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  const viewer = await getViewer();
  if (raw.audience !== "public" && !isMember(viewer?.role)) notFound();
  const [event, people, reg] = await Promise.all([
    toEventPublic(raw),
    getPeopleByIds(raw.organizerIds),
    viewer?.uid ? getRegistration(raw.id, viewer.uid) : Promise.resolve(null),
  ]);
  const organizers = await Promise.all(people.map(toPublic));
  const past = new Date(event.startAt).getTime() < Date.now();
  const deadlinePassed =
    !!event.registrationDeadline && new Date(event.registrationDeadline).getTime() < Date.now();
  const roleOk = viewer ? audienceAllows(event.audience, viewer.role) : false;
  const reason = past
    ? "This event has ended."
    : !event.registrationOpen
      ? "Registration is not open."
      : deadlinePassed
        ? "The registration deadline has passed."
        : viewer && !roleOk
          ? `Open to ${event.audience} only.`
          : null;
  const registration =
    reg && reg.status !== "cancelled"
      ? reg.status === "waitlisted"
        ? "waitlisted"
        : "registered"
      : null;

  const action =
    past && !registration ? null : viewer && isMember(viewer.role) ? (
      <RegisterButton
        eventId={event.id}
        registration={registration}
        canRegister={reason === null}
        reason={reason}
      />
    ) : event.registrationOpen && !past ? (
      <div className="flex flex-col gap-2">
        <Button asChild className="w-full">
          <Link href={`/sign-in?next=/events/${event.slug}`}>Sign in to register</Link>
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          Registration is for department members.
        </p>
      </div>
    ) : null;

  return (
    <EventDetail
      event={event}
      organizers={organizers}
      backHref="/events"
      backLabel="Events"
      action={action}
    />
  );
}
