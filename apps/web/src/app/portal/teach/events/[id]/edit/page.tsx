import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { StatusPill } from "@/components/shared/status-pill";
import { Card, CardContent } from "@/components/ui/card";
import { EventForm } from "@/features/events/components/event-form";
import { getEvent, listRegistrations } from "@/features/events/events.repo";
import { requirePermission } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { mediaRefIdOf } from "@/lib/media/commit";
import { resolveUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Edit event" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("events:create");
  const { id } = await params;
  const ev = await getEvent(id);
  if (!ev) notFound();
  const mine =
    ev.createdBy === user.uid || (!!user.personId && ev.organizerIds.includes(user.personId));
  if (!mine && !can(user.role, "events:edit-any")) notFound();
  const [regs, coverUrl, galleryEntries] = await Promise.all([
    ev.registrationOpen || ev.registeredCount > 0 ? listRegistrations(ev.id) : Promise.resolve([]),
    resolveUrl(ev.coverPath),
    Promise.all(
      (ev.galleryPaths ?? []).map(async (p) => {
        const url = await resolveUrl(p);
        return url ? { id: mediaRefIdOf(p), previewUrl: url } : null;
      }),
    ),
  ]);
  const initialGallery = galleryEntries.filter((x): x is { id: string; previewUrl: string } =>
    Boolean(x),
  );
  const active = regs.filter((r) => r.status !== "cancelled");

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/teach/events"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My events
      </Link>
      <PortalPageHeader title="Edit event" description={ev.title} />
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <EventForm
          event={ev}
          initialCoverUrl={coverUrl}
          initialGallery={initialGallery}
          initialOrganizers={ev.organizers.map((o) => ({ id: o.personId, name: o.name }))}
          canPublish={can(user.role, "events:publish")}
          canFeature={can(user.role, "events:edit-any")}
          backHref="/portal/teach/events"
        />
        <aside className="flex h-fit flex-col gap-4 lg:sticky lg:top-24">
          <Card>
            <CardContent className="flex flex-col gap-3 p-4">
              <h2 className="text-sm font-semibold">
                Registrations <span className="num text-muted-foreground">({active.length})</span>
              </h2>
              {active.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {ev.registrationOpen ? "No one has registered yet." : "Registration is not open."}
                </p>
              ) : (
                <ul className="flex max-h-[420px] flex-col divide-y overflow-y-auto text-sm">
                  {active.map((r) => (
                    <li key={r.uid} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.name}</p>
                        <p className="text-muted-foreground truncate text-xs">
                          {r.email} · <span className="num">{formatDate(r.registeredAt)}</span>
                        </p>
                      </div>
                      <StatusPill status={r.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
