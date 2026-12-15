import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { isMember } from "@eee/rbac";

import { JsonLd } from "@/components/shared/json-ld";
import { Button } from "@/components/ui/button";
import { audienceAllows } from "@/features/events/audience";
import { EventDetail } from "@/features/events/components/event-detail";
import { RegisterButton } from "@/features/events/components/register-button";
import { getEventBySlug, getRegistration, toEventPublic } from "@/features/events/events.repo";
import { getPeopleByIds, toPublic } from "@/features/people/people.repo";
import type { LoadViewer } from "@/lib/routes/viewer-source";
import { buildBreadcrumbJsonLd, buildEventJsonLd, seoImageUrl } from "@/lib/seo";

export type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const raw = await getEventBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  if (raw.audience !== "public") return { title: "Event", robots: { index: false, follow: false } };
  const e = await toEventPublic(raw);
  const img = seoImageUrl(e.coverUrl);
  const canonical = `/events/${e.slug}`;
  return {
    title: e.title,
    description: e.summary ?? undefined,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title: e.title,
      description: e.summary ?? undefined,
      url: canonical,
      ...(img ? { images: [{ url: img, alt: e.title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: e.title,
      description: e.summary ?? undefined,
      ...(img ? { images: [img] } : {}),
    },
  };
}

export async function renderEventPage({ params }: Props, loadViewer: LoadViewer) {
  const { slug } = await params;
  const raw = await getEventBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  const viewer = await loadViewer();
  // Non-public events are visible only to signed-in members the audience actually includes
  // (e.g. an alumni-only event is not shown to students).
  if (
    raw.audience !== "public" &&
    !(viewer && isMember(viewer.role) && audienceAllows(raw.audience, viewer.role))
  ) {
    notFound();
  }
  const [event, people, reg] = await Promise.all([
    toEventPublic(raw),
    getPeopleByIds(raw.organizerIds),
    viewer?.uid ? getRegistration(raw.id, viewer.uid) : Promise.resolve(null),
  ]);
  const organizers = await Promise.all(
    people
      .filter((p) =>
        isMember(viewer?.role)
          ? p.visibility === "public" || p.visibility === "members"
          : p.visibility === "public",
      )
      .map(toPublic),
  );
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
    <>
      {raw.audience === "public" ? (
        <>
          <JsonLd data={buildEventJsonLd(event, organizers)} />
          <JsonLd
            data={buildBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Events", path: "/events" },
              { name: event.title, path: `/events/${event.slug}` },
            ])}
          />
        </>
      ) : null}
      <EventDetail
        event={event}
        organizers={organizers}
        backHref="/events"
        backLabel="Events"
        action={action}
      />
    </>
  );
}
