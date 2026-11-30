"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { buildTextTokens, eventToSearchDoc } from "@eee/search";
import {
  eventInput,
  publishStatus,
  type Event,
  type EventRegistration,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { audienceAllows } from "@/features/events/audience";
import {
  cancelRegistration,
  deleteEvent,
  getEvent,
  registerForEvent,
  saveEvent,
  updateEvent,
} from "@/features/events/events.repo";
import { getPeopleByIds } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requireMember, requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";
import { dropMediaObject, withCoverUpdate } from "@/lib/media/commit";

const id = z.string().min(1).max(64);
const saveInput = z.object({
  id: id.nullable().optional(),
  status: publishStatus,
  data: eventInput,
});

function canEditEvent(user: User, ev: Event) {
  if (can(user.role, "events:edit-any")) return true;
  if (!can(user.role, "events:edit-own")) return false;
  return ev.createdBy === user.uid || (!!user.personId && ev.organizerIds.includes(user.personId));
}

function invalidateEvents(slug: string) {
  revalidateTag(CACHE_TAGS.events);
  revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/events");
  revalidatePath(`/events/${slug}`);
  revalidatePath("/portal/events");
  revalidatePath(`/portal/events/${slug}`);
  revalidatePath("/portal/teach/events");
  revalidatePath("/portal/admin/events");
}

export async function saveEventAction(raw: unknown) {
  return safeAction("events.save", async () => {
    const user = await requireMember();
    if (!can(user.role, "events:create")) throw new AppError("forbidden");
    const input = saveInput.parse(raw);
    const d = input.data;
    const wantsPublish = input.status === "published";
    if (wantsPublish && !can(user.role, "events:publish")) throw new AppError("forbidden");
    if (d.endAt && new Date(d.endAt).getTime() < new Date(d.startAt).getTime()) {
      throw new AppError("validation", undefined, {
        fieldErrors: { endAt: "End must be after the start." },
      });
    }
    if (
      d.registrationDeadline &&
      new Date(d.registrationDeadline).getTime() > new Date(d.startAt).getTime()
    ) {
      throw new AppError("validation", undefined, {
        fieldErrors: { registrationDeadline: "Deadline must be before the event starts." },
      });
    }

    const organizers = await getPeopleByIds(d.organizerIds);
    const fields = {
      title: d.title,
      summary: d.summary?.trim() || null,
      description: d.description?.trim() || null,
      type: d.type,
      startAt: d.startAt,
      endAt: d.endAt ?? null,
      location: d.location?.trim() || null,
      isOnline: d.isOnline,
      registrationOpen: d.registrationOpen,
      registrationDeadline: d.registrationDeadline ?? null,
      capacity: d.capacity ?? null,
      organizers: organizers.map((p) => ({ personId: p.id, name: p.fullName, slug: p.slug })),
      organizerIds: organizers.map((p) => p.id),
      audience: d.audience,
      featured: d.featured,
      status: input.status,
      searchTokens: buildTextTokens(d.title, [
        d.location ?? "",
        d.type,
        ...organizers.map((p) => p.fullName),
      ]),
    } satisfies Partial<Event>;
    const now = new Date().toISOString();

    if (input.id) {
      const existing = await getEvent(input.id);
      if (!existing) throw new AppError("not-found", "Event");
      if (!canEditEvent(user, existing)) throw new AppError("forbidden");
      const { coverPath, change: coverChange } = await withCoverUpdate(
        {
          kind: "event-cover",
          mediaId: d.coverMediaId,
          previousPath: existing.coverPath,
          actor: user,
          canOverrideOwner: can(user.role, "events:edit-any"),
        },
        async ({ coverPath: nextCoverPath }) => {
          await updateEvent(existing.id, { ...fields, coverPath: nextCoverPath });
        },
      );
      const merged: Event = { ...existing, ...fields, coverPath, updatedAt: now };
      await upsertSearchDoc(eventToSearchDoc(merged, now), `event_${existing.id}`);
      await writeAudit({
        actor: user,
        action: "event.update",
        targetType: "event",
        targetId: existing.id,
        targetLabel: d.title,
        diff: {
          status: [existing.status, input.status],
          ...(coverChange !== "unchanged" ? { cover: coverChange } : {}),
        },
        ...(await requestMeta()),
      });
      invalidateEvents(existing.slug);
      return { id: existing.id, slug: existing.slug };
    }

    const { coverPath, result: ev } = await withCoverUpdate(
      {
        kind: "event-cover",
        mediaId: d.coverMediaId,
        previousPath: null,
        actor: user,
        canOverrideOwner: can(user.role, "events:edit-any"),
      },
      async ({ coverPath: nextCoverPath }) => {
        const created: Event = {
          id: newId(),
          tenantId: "eee",
          createdAt: now,
          updatedAt: now,
          createdBy: user.uid,
          slug: slugWithSuffix(d.title),
          coverPath: nextCoverPath,
          registeredCount: 0,
          ...fields,
        };
        await saveEvent(created);
        return created;
      },
    );
    await upsertSearchDoc(eventToSearchDoc(ev, now));
    await writeAudit({
      actor: user,
      action: "event.create",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      ...(coverPath ? { diff: { cover: "changed" } } : {}),
      ...(await requestMeta()),
    });
    invalidateEvents(ev.slug);
    return { id: ev.id, slug: ev.slug };
  });
}

export async function deleteEventAction(eventId: string) {
  return safeAction("events.delete", async () => {
    const user = await requireMember();
    const ev = await getEvent(id.parse(eventId));
    if (!ev) throw new AppError("not-found", "Event");
    const own = canEditEvent(user, ev) && ev.status !== "published";
    if (!own && !can(user.role, "events:delete")) throw new AppError("forbidden");
    if (ev.registeredCount > 0 && !can(user.role, "events:delete"))
      throw blocked("People have registered for this event; ask the office to remove it.");
    await deleteEvent(ev.id);
    await dropMediaObject(ev.coverPath);
    await upsertSearchDoc(null, `event_${ev.id}`);
    await writeAudit({
      actor: user,
      action: "event.delete",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      ...(await requestMeta()),
    });
    invalidateEvents(ev.slug);
  });
}

export async function registerForEventAction(eventId: string) {
  return safeAction("events.register", async () => {
    const user = await requirePermission("events:register");
    const ev = await getEvent(id.parse(eventId));
    if (!ev || ev.status !== "published") throw new AppError("not-found", "Event");
    if (!ev.registrationOpen) throw blocked("Registration is closed for this event.");
    if (ev.registrationDeadline && new Date(ev.registrationDeadline).getTime() < Date.now())
      throw blocked("The registration deadline has passed.");
    if (new Date(ev.startAt).getTime() < Date.now())
      throw blocked("This event has already started.");
    if (!audienceAllows(ev.audience, user.role))
      throw blocked("This event is not open to your role.", "forbidden");

    const reg: EventRegistration = {
      uid: user.uid,
      personId: user.personId,
      name: user.displayName,
      email: user.email,
      registeredAt: new Date().toISOString(),
      status: "registered",
    };
    const status = await registerForEvent(ev.id, reg);
    await writeAudit({
      actor: user,
      action: "event.register",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      diff: { status },
      ...(await requestMeta()),
    });
    revalidatePath(`/portal/events/${ev.slug}`);
    revalidatePath("/portal/events");
    revalidatePath("/portal");
    return { status };
  });
}

export async function cancelRegistrationAction(eventId: string) {
  return safeAction("events.cancel", async () => {
    const user = await requirePermission("events:register");
    const ev = await getEvent(id.parse(eventId));
    if (!ev) throw new AppError("not-found", "Event");
    if (new Date(ev.startAt).getTime() < Date.now())
      throw blocked("This event has already started.");
    await cancelRegistration(ev.id, user.uid);
    await writeAudit({
      actor: user,
      action: "event.cancel",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      ...(await requestMeta()),
    });
    revalidatePath(`/portal/events/${ev.slug}`);
    revalidatePath("/portal/events");
    revalidatePath("/portal");
  });
}
