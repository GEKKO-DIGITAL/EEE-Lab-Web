import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Pencil, Plus, Users } from "lucide-react";

import { EVENT_TYPE_LABEL } from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { listEventsForOrganizer } from "@/features/events/events.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "My events" };

export default async function TeachEventsPage() {
  const user = await requirePermission("events:create");
  const events = await listEventsForOrganizer({ personId: user.personId, uid: user.uid });
  const now = Date.now();
  const upcoming = events
    .filter((e) => new Date(e.startAt).getTime() >= now)
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const past = events.filter((e) => new Date(e.startAt).getTime() < now);

  return (
    <div className="flex flex-col gap-8">
      <PortalPageHeader
        title="My events"
        description="Seminars, workshops and competitions you organize. Drafts stay private until published."
        action={
          <Button asChild size="sm" className="press">
            <Link href="/portal/teach/events/new">
              <Plus className="size-4" /> New event
            </Link>
          </Button>
        }
      />
      {events.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No events yet"
          description="Create a seminar or workshop and open registration for members."
          action={
            <Button asChild size="sm">
              <Link href="/portal/teach/events/new">Create an event</Link>
            </Button>
          }
        />
      ) : (
        <>
          <EventGroup title="Upcoming" items={upcoming} />
          <EventGroup title="Past" items={past} />
        </>
      )}
    </div>
  );
}

function EventGroup({
  title,
  items,
}: {
  title: string;
  items: Awaited<ReturnType<typeof listEventsForOrganizer>>;
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-muted-foreground text-sm font-semibold">
        {title} <span className="num">({items.length})</span>
      </h2>
      <Card>
        <CardContent className="divide-y p-0">
          {items.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:flex-nowrap"
            >
              <div className="num flex w-14 shrink-0 flex-col text-center leading-tight">
                <span className="text-lg font-semibold">{new Date(e.startAt).getDate()}</span>
                <span className="text-muted-foreground text-[10px] uppercase tracking-wider">
                  {new Date(e.startAt).toLocaleDateString("en-GB", { month: "short" })}
                </span>
              </div>
              <div className="min-w-0 flex-1 basis-[calc(100%-4.5rem)] sm:basis-auto">
                <Link
                  href={
                    e.status === "published"
                      ? `/portal/events/${e.slug}`
                      : `/portal/teach/events/${e.id}/edit`
                  }
                  className="hover:text-primary line-clamp-1 text-[15px] font-medium"
                >
                  {e.title}
                </Link>
                <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="num">{formatDate(e.startAt)}</span>
                  <span>· {EVENT_TYPE_LABEL[e.type]}</span>
                  {e.audience !== "public" ? (
                    <Badge variant="outline" className="h-4 px-1 text-[10px] capitalize">
                      {e.audience}
                    </Badge>
                  ) : null}
                  {e.registrationOpen ? (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" /> <span className="num">{e.registeredCount}</span>
                      {e.capacity ? <span className="num">/ {e.capacity}</span> : null}
                    </span>
                  ) : null}
                </p>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
                <StatusPill status={e.status} />
                <Button variant="ghost" size="icon" asChild aria-label="Edit">
                  <Link href={`/portal/teach/events/${e.id}/edit`}>
                    <Pencil className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </section>
  );
}
