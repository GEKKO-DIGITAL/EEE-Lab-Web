import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, MapPin, Users, Video } from "lucide-react";

import {
  EVENT_FORMAT_LABEL,
  EVENT_TYPE_LABEL,
  resolveEventFormat,
  type EventPublic,
  type PersonPublic,
} from "@eee/schemas";

import { PersonChip } from "@/components/cards/person-card";
import { Container } from "@/components/shared/page-header";
import { RichText } from "@/components/shared/rich-text";
import { Badge } from "@/components/ui/badge";
import { EventGallery } from "@/features/events/components/event-gallery";
import { formatDate, formatDateRange, formatTime } from "@/lib/format";

/** Shared between the public event page and the portal event page. */
export function EventDetail({
  event,
  organizers,
  backHref,
  backLabel,
  action,
  embedded = false,
}: {
  event: EventPublic;
  organizers: PersonPublic[];
  backHref: string;
  backLabel: string;
  action?: React.ReactNode;
  /** Inside the portal shell: no outer padding. */
  embedded?: boolean;
}) {
  const past = new Date(event.startAt).getTime() < Date.now();
  const spotsLeft =
    event.capacity != null ? Math.max(0, event.capacity - event.registeredCount) : null;

  return (
    <Container
      className={
        embedded
          ? "flex flex-col gap-8 px-0 sm:px-0 lg:px-0"
          : "flex flex-col gap-10 py-10 sm:py-14"
      }
      size="lg"
    >
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> {backLabel}
      </Link>
      <div className="bg-surface-2 relative aspect-[21/9] w-full overflow-hidden rounded-2xl border">
        {event.coverUrl ? (
          <Image
            src={event.coverUrl}
            alt=""
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-cover"
          />
        ) : (
          <div className="dotted-slot absolute inset-0" />
        )}
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <article className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
                {EVENT_TYPE_LABEL[event.type]}
              </Badge>
              {past ? (
                <Badge variant="secondary">Past event</Badge>
              ) : event.registrationOpen ? (
                <Badge className="bg-success text-success-foreground">Registration open</Badge>
              ) : null}
              {event.audience !== "public" ? (
                <Badge variant="secondary" className="capitalize">
                  {event.audience} only
                </Badge>
              ) : null}
            </div>
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {event.title}
            </h1>
            {event.summary ? (
              <p className="text-muted-foreground text-pretty text-lg">{event.summary}</p>
            ) : null}
          </div>
          {event.description ? (
            <RichText text={event.description} className="max-w-3xl text-[15px] leading-relaxed" />
          ) : null}
          {event.galleryUrls?.length ? (
            <EventGallery urls={event.galleryUrls} title={event.title} />
          ) : null}
          {organizers.length > 0 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
                Organisers
              </h2>
              <ul className="flex flex-wrap gap-x-6 gap-y-3">
                {organizers.map((o) => (
                  <li key={o.id}>
                    <PersonChip
                      name={o.fullName}
                      slug={o.slug}
                      kind="teacher"
                      sub={o.designation}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </article>
        <aside className="bg-card flex h-fit flex-col gap-5 rounded-xl border p-5 lg:sticky lg:top-24">
          <dl className="flex flex-col gap-4 text-sm">
            <Fact icon={CalendarDays} label="Date">
              {event.endAt && formatDate(event.endAt) !== formatDate(event.startAt)
                ? formatDateRange(event.startAt, event.endAt)
                : formatDate(event.startAt)}
            </Fact>
            <Fact icon={Clock} label="Time">
              {formatTime(event.startAt)}
              {event.endAt ? ` – ${formatTime(event.endAt)}` : ""}
            </Fact>
            {(() => {
              const fmt = resolveEventFormat(event);
              return (
                <>
                  <Fact icon={fmt === "onsite" ? MapPin : Video} label="Format">
                    {EVENT_FORMAT_LABEL[fmt]}
                  </Fact>
                  {fmt !== "online" || event.location ? (
                    <Fact
                      icon={fmt === "online" ? Video : MapPin}
                      label={fmt === "online" ? "Platform" : "Venue"}
                    >
                      {event.location ?? "To be announced"}
                    </Fact>
                  ) : null}
                </>
              );
            })()}
            {event.capacity != null ? (
              <Fact icon={Users} label="Capacity">
                <span className="num">
                  {event.registeredCount}/{event.capacity}
                </span>{" "}
                registered{spotsLeft === 0 ? " · waitlist open" : ""}
              </Fact>
            ) : null}
            {event.registrationDeadline ? (
              <Fact icon={Clock} label="Register by">
                {formatDate(event.registrationDeadline)}
              </Fact>
            ) : null}
          </dl>
          {action}
        </aside>
      </div>
    </Container>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-col">
        <dt className="text-muted-foreground text-xs">{label}</dt>
        <dd className="break-words font-medium">{children}</dd>
      </div>
    </div>
  );
}
