import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { can } from "@eee/rbac";

import { PortalPageHeader } from "@/components/shared/portal-page";
import { EventForm } from "@/features/events/components/event-form";
import { getPersonById } from "@/features/people/people.repo";
import { requirePermission } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "New event" };

export default async function NewEventPage() {
  const user = await requirePermission("events:create");
  const person = user.personId ? await getPersonById(user.personId) : null;
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/portal/teach/events"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> My events
      </Link>
      <PortalPageHeader
        title="New event"
        description="Publish now or save a draft. Published events with a public audience appear on the website."
      />
      <EventForm
        event={null}
        initialOrganizers={
          person
            ? [{ id: person.id, name: person.fullName, sub: person.designation ?? undefined }]
            : []
        }
        canPublish={can(user.role, "events:publish")}
        backHref="/portal/teach/events"
      />
    </div>
  );
}
