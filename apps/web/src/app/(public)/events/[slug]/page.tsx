import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { isMember } from "@eee/rbac";

import { Button } from "@/components/ui/button";
import { EventDetail } from "@/features/events/components/event-detail";
import { getEventBySlug, toEventPublic } from "@/features/events/events.repo";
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
  const [event, people] = await Promise.all([toEventPublic(raw), getPeopleByIds(raw.organizerIds)]);
  const organizers = await Promise.all(people.map(toPublic));
  const past = new Date(event.startAt).getTime() < Date.now();

  const action = past ? null : viewer && isMember(viewer.role) ? (
    <Button asChild className="w-full">
      <Link href={`/portal/events/${event.slug}`}>Register in portal</Link>
    </Button>
  ) : event.registrationOpen ? (
    <div className="flex flex-col gap-2">
      <Button asChild className="w-full">
        <Link href={`/sign-in?next=/portal/events/${event.slug}`}>Sign in to register</Link>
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
