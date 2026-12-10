"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { buildTextTokens, eventToSearchDoc } from "@eee/search";
import {
  audienceToRoleRooms,
  EVENT_MAX_GALLERY_IMAGES,
  eventInput,
  eventRoom,
  formatEventWhere,
  isNotificationRole,
  publishStatus,
  resolveEventFormat,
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
import {
  emitBroadcastNotification,
  emitDirectNotification,
  emitDirectToPeople,
} from "@/features/notifications/emit";
import {
  trackEventRoomRegistration,
  untrackEventRoomRegistration,
} from "@/features/notifications/notifications.repo";
import { getPeopleByIds } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { requireMember, requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";
import { dropMediaObject, withCoverUpdate, withMediaGalleryUpdate } from "@/lib/media/commit";
import { getRealtimeBus } from "@/lib/realtime/hub";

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

function invalidateEvents(opts: {
  slug: string;
  affectsPublic: boolean;
  affectsFeatured: boolean;
  statusChanged: boolean;
}) {
  revalidatePath("/portal/events");
  revalidatePath(`/portal/events/${opts.slug}`);
  revalidatePath("/portal/teach/events");
  revalidatePath("/portal/admin/events");
  if (!opts.affectsPublic) return;

  revalidateTag(entityTag.event(opts.slug));
  revalidateTag(CACHE_TAGS.eventsList);
  if (opts.affectsFeatured) revalidateTag(CACHE_TAGS.eventsFeatured);
  if (opts.statusChanged) revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/events");
  revalidatePath(`/events/${opts.slug}`);
  if (opts.affectsFeatured) revalidatePath("/");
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
    const resolvedFormat = d.format ?? (d.isOnline ? "online" : "onsite");
    const fields = {
      title: d.title,
      summary: d.summary?.trim() || null,
      description: d.description?.trim() || null,
      type: d.type,
      startAt: d.startAt,
      endAt: d.endAt ?? null,
      location: d.location?.trim() || null,
      format: resolvedFormat,
      isOnline: resolvedFormat !== "onsite",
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
      const {
        coverPath,
        change: coverChange,
        result: galleryPaths,
      } = await withCoverUpdate(
        {
          kind: "event-cover",
          mediaId: d.coverMediaId,
          previousPath: existing.coverPath,
          actor: user,
          canOverrideOwner: can(user.role, "events:edit-any"),
        },
        async ({ coverPath: nextCoverPath }) => {
          const { galleryPaths: nextGalleryPaths } = await withMediaGalleryUpdate(
            {
              kind: "event-photo",
              items: d.galleryItems,
              previousPaths: existing.galleryPaths ?? [],
              maxItems: EVENT_MAX_GALLERY_IMAGES,
              actor: user,
              canOverrideOwner: can(user.role, "events:edit-any"),
            },
            async ({ galleryPaths: resolvedGallery }) => {
              await updateEvent(existing.id, {
                ...fields,
                coverPath: nextCoverPath,
                galleryPaths: resolvedGallery,
              });
            },
          );
          return nextGalleryPaths;
        },
      );
      const merged: Event = { ...existing, ...fields, coverPath, galleryPaths, updatedAt: now };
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
      const addedOrganizers = merged.organizerIds.filter(
        (oid) => !existing.organizerIds.includes(oid),
      );
      if (addedOrganizers.length > 0) {
        await emitDirectToPeople({
          personIds: addedOrganizers,
          excludeUid: user.uid,
          type: "event.organizer_assigned",
          category: "event",
          title: "Assigned as event organizer",
          body: `You were added as an organizer for "${merged.title}".`,
          href: "/portal/teach/events",
          actorName: user.displayName,
          dedupeKey: `event:organizer:${existing.id}:${now}`,
        });
      }
      if (input.status === "published" && existing.status !== "published") {
        await emitBroadcastNotification({
          targetRooms: audienceToRoleRooms(merged.audience),
          excludeUid: user.uid,
          type: "event.published",
          category: "event",
          title: `New event: ${merged.title}`,
          body: merged.summary || `Scheduled for ${formatEventWhere(merged, "EEE Department")}.`,
          href: `/events/${existing.slug}`,
          actorName: user.displayName,
          dedupeKey: `event:publish:${existing.id}`,
        });
      } else if (existing.status === "published") {
        const scheduleChanged =
          existing.startAt !== merged.startAt ||
          existing.location !== merged.location ||
          resolveEventFormat(existing) !== resolveEventFormat(merged);
        if (input.status !== "published") {
          await emitBroadcastNotification({
            targetRooms: [eventRoom(existing.id)],
            excludeUid: user.uid,
            type: "event.cancelled",
            category: "event",
            title: `Event cancelled: ${merged.title}`,
            body: "An event you registered for has been unpublished or cancelled.",
            href: "/events",
            actorName: user.displayName,
            dedupeKey: `event:cancel:${existing.id}:${now}`,
          });
        } else if (scheduleChanged) {
          await emitBroadcastNotification({
            targetRooms: [eventRoom(existing.id)],
            excludeUid: user.uid,
            type: "event.updated",
            category: "event",
            title: `Event updated: ${merged.title}`,
            body: "The schedule or location for an event you registered for has changed.",
            href: `/events/${existing.slug}`,
            actorName: user.displayName,
            dedupeKey: `event:update:${existing.id}:${now}`,
          });
        }
      }
      const affectsPublic = input.status === "published" || existing.status === "published";
      invalidateEvents({
        slug: existing.slug,
        affectsPublic,
        affectsFeatured:
          affectsPublic && (merged.audience === "public" || existing.audience === "public"),
        statusChanged: (input.status === "published") !== (existing.status === "published"),
      });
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
        const { result: created } = await withMediaGalleryUpdate(
          {
            kind: "event-photo",
            items: d.galleryItems ?? [],
            previousPaths: [],
            maxItems: EVENT_MAX_GALLERY_IMAGES,
            actor: user,
            canOverrideOwner: can(user.role, "events:edit-any"),
          },
          async ({ galleryPaths: nextGalleryPaths }) => {
            const doc: Event = {
              id: newId(),
              tenantId: "eee",
              createdAt: now,
              updatedAt: now,
              createdBy: user.uid,
              slug: slugWithSuffix(d.title),
              coverPath: nextCoverPath,
              galleryPaths: nextGalleryPaths,
              registeredCount: 0,
              ...fields,
            };
            await saveEvent(doc);
            return doc;
          },
        );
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
    if (ev.organizerIds.length > 0) {
      await emitDirectToPeople({
        personIds: ev.organizerIds,
        excludeUid: user.uid,
        type: "event.organizer_assigned",
        category: "event",
        title: "Assigned as event organizer",
        body: `You were added as an organizer for "${ev.title}".`,
        href: "/portal/teach/events",
        actorName: user.displayName,
        dedupeKey: `event:organizer:${ev.id}:create`,
      });
    }
    if (ev.status === "published") {
      await emitBroadcastNotification({
        targetRooms: audienceToRoleRooms(ev.audience),
        excludeUid: user.uid,
        type: "event.published",
        category: "event",
        title: `New event: ${ev.title}`,
        body: ev.summary || `Scheduled for ${formatEventWhere(ev, "EEE Department")}.`,
        href: `/events/${ev.slug}`,
        actorName: user.displayName,
        dedupeKey: `event:publish:${ev.id}`,
      });
    }
    const isPub = ev.status === "published";
    invalidateEvents({
      slug: ev.slug,
      affectsPublic: isPub,
      affectsFeatured: isPub && ev.audience === "public",
      statusChanged: isPub,
    });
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
    await Promise.all([
      dropMediaObject(ev.coverPath),
      ...(ev.galleryPaths ?? []).map((p) => dropMediaObject(p)),
    ]);
    await upsertSearchDoc(null, `event_${ev.id}`);
    await writeAudit({
      actor: user,
      action: "event.delete",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      ...(await requestMeta()),
    });
    if (ev.status === "published" && ev.registeredCount > 0) {
      await emitBroadcastNotification({
        targetRooms: [eventRoom(ev.id)],
        excludeUid: user.uid,
        type: "event.cancelled",
        category: "event",
        title: `Event cancelled: ${ev.title}`,
        body: "An event you registered for has been removed.",
        href: "/events",
        actorName: user.displayName,
        dedupeKey: `event:delete:${ev.id}`,
      });
    }
    const wasPub = ev.status === "published";
    invalidateEvents({
      slug: ev.slug,
      affectsPublic: wasPub,
      affectsFeatured: wasPub && ev.audience === "public",
      statusChanged: wasPub,
    });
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
    if (isNotificationRole(user.role)) {
      try {
        await trackEventRoomRegistration(user, ev.id);
      } catch (err) {
        console.error("[notifications] failed to track event room registration", err);
      }
      getRealtimeBus().joinRoomForUser(user.uid, eventRoom(ev.id));
    }
    await writeAudit({
      actor: user,
      action: "event.register",
      targetType: "event",
      targetId: ev.id,
      targetLabel: ev.title,
      diff: { status },
      ...(await requestMeta()),
    });
    const dedupeKey = `event:reg:${ev.id}:${user.uid}:${reg.registeredAt}`;
    if (ev.organizerIds.length > 0) {
      await emitDirectToPeople({
        personIds: ev.organizerIds,
        excludeUid: user.uid,
        type: "event.registration_received",
        category: "event",
        title: `New event ${status === "waitlisted" ? "waitlist entry" : "registration"}`,
        body: `${user.displayName} ${status === "waitlisted" ? "joined the waitlist for" : "registered for"} "${ev.title}".`,
        href: "/portal/teach/events",
        actorName: user.displayName,
        dedupeKey,
      });
    } else if (ev.createdBy) {
      await emitDirectNotification({
        recipientUid: ev.createdBy,
        excludeUid: user.uid,
        type: "event.registration_received",
        category: "event",
        title: `New event ${status === "waitlisted" ? "waitlist entry" : "registration"}`,
        body: `${user.displayName} ${status === "waitlisted" ? "joined the waitlist for" : "registered for"} "${ev.title}".`,
        href: "/portal/teach/events",
        actorName: user.displayName,
        dedupeKey,
      });
    }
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
    if (isNotificationRole(user.role)) {
      try {
        await untrackEventRoomRegistration(user, ev.id);
      } catch (err) {
        console.error("[notifications] failed to untrack event room registration", err);
      }
      getRealtimeBus().leaveRoomForUser(user.uid, eventRoom(ev.id));
    }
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
