import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { audienceAllows } from "@/features/events/audience";
import { EventDetail } from "@/features/events/components/event-detail";
import { RegisterButton } from "@/features/events/components/register-button";
import { getEventBySlug, getRegistration, toEventPublic } from "@/features/events/events.repo";
import { getPeopleByIds, toPublic } from "@/features/people/people.repo";
import { requireMember } from "@/lib/auth/guards";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  return { title: e?.title ?? "Event" };
}

export default async function PortalEventPage({ params }: Props) {
  const user = await requireMember();
  const { slug } = await params;
  const raw = await getEventBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  const [event, people, reg] = await Promise.all([
    toEventPublic(raw),
    getPeopleByIds(raw.organizerIds),
    getRegistration(raw.id, user.uid),
  ]);
  const organizers = await Promise.all(people.map(toPublic));

  const past = new Date(event.startAt).getTime() < Date.now();
  const deadlinePassed =
    !!event.registrationDeadline && new Date(event.registrationDeadline).getTime() < Date.now();
  const roleOk = audienceAllows(event.audience, user.role);
  const reason = past
    ? "This event has ended."
    : !event.registrationOpen
      ? "Registration is not open."
      : deadlinePassed
        ? "The registration deadline has passed."
        : !roleOk
          ? `Open to ${event.audience} only.`
          : null;
  const registration =
    reg && reg.status !== "cancelled"
      ? reg.status === "waitlisted"
        ? "waitlisted"
        : "registered"
      : null;

  return (
    <EventDetail
      event={event}
      organizers={organizers}
      backHref="/portal/events"
      backLabel="Events"
      embedded
      action={
        past && !registration ? null : (
          <RegisterButton
            eventId={event.id}
            registration={registration}
            canRegister={reason === null}
            reason={reason}
          />
        )
      }
    />
  );
}
