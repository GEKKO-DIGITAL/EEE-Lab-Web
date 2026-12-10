import "server-only";

import {
  COLLECTIONS,
  type Event,
  type EventPublic,
  type EventRegistration,
  type Page,
  type PublishStatus,
} from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead, entityTag, timeBucketIso } from "@/lib/cache";
import { getDb, inc, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

const UPCOMING: OrderBy[] = [["startAt", "asc"]];
const PAST: OrderBy[] = [["startAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Event>(COLLECTIONS.events);
}

export async function toEventPublic(e: Event): Promise<EventPublic> {
  const { searchTokens: _s, tenantId: _t, createdBy: _c, coverPath, galleryPaths, ...rest } = e;
  const [coverUrl, rawGalleryUrls] = await Promise.all([
    resolveUrl(coverPath),
    Promise.all((galleryPaths ?? []).map((p) => resolveUrl(p))),
  ]);
  return {
    ...rest,
    coverUrl,
    galleryUrls: rawGalleryUrls.filter((u): u is string => Boolean(u)),
  };
}

export type EventsListParams = {
  scope: "upcoming" | "past";
  type?: Event["type"] | null;
  limit: number;
  cursor?: string | null;
  status?: PublishStatus | "all";
  includeMembersOnly?: boolean;
  now?: string;
};

async function runListEvents(params: EventsListParams): Promise<Page<EventPublic>> {
  const c = await col();
  const now = params.now ?? new Date().toISOString();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  if (params.type) where.push(["type", "==", params.type]);
  if (!params.includeMembersOnly) where.push(["audience", "==", "public"]);
  where.push(params.scope === "upcoming" ? ["startAt", ">=", now] : ["startAt", "<", now]);
  const order = params.scope === "upcoming" ? UPCOMING : PAST;
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, order);
  return { ...page, items: await Promise.all(page.items.map(toEventPublic)) };
}

const listPublishedEventsCached = cachedRead(
  ["events-list-published"],
  async (
    scope: "upcoming" | "past",
    type: string,
    limit: number,
    cursor: string,
    includeMembersOnly: boolean,
    nowBucket: string,
  ): Promise<Page<EventPublic>> =>
    runListEvents({
      scope,
      type: (type || null) as Event["type"] | null,
      limit,
      cursor: cursor || null,
      status: "published",
      includeMembersOnly,
      now: nowBucket,
    }),
  { tags: [CACHE_TAGS.events, CACHE_TAGS.eventsList], revalidate: CACHE_TTL.feed },
);

export async function listEvents(params: EventsListParams): Promise<Page<EventPublic>> {
  const status = params.status ?? "published";
  if (status === "published" && !params.now) {
    return listPublishedEventsCached(
      params.scope,
      params.type ?? "",
      params.limit,
      params.cursor ?? "",
      Boolean(params.includeMembersOnly),
      timeBucketIso(CACHE_TTL.feed * 1000),
    );
  }
  return runListEvents(params);
}

/** Admin list: every event regardless of audience/time, optional status filter, newest first. */
export async function listEventsAdmin(params: {
  status?: PublishStatus | null;
  limit: number;
  cursor?: string | null;
}): Promise<Page<Event>> {
  const c = await col();
  const where: Where[] = params.status ? [["status", "==", params.status]] : [];
  const rows = await c.query(pageSpec({ where, orderBy: PAST }, params.limit, params.cursor));
  return toPage(rows, params.limit, PAST);
}

/** Staff view: events a person organizes or created, any status, newest first. */
export async function listEventsForOrganizer(opts: {
  personId: string | null;
  uid: string;
  limit?: number;
}): Promise<Event[]> {
  const c = await col();
  const limit = opts.limit ?? 100;
  const [byOrganizer, byCreator] = await Promise.all([
    opts.personId
      ? c.query({
          where: [["organizerIds", "array-contains", opts.personId]],
          orderBy: PAST,
          limit,
        })
      : Promise.resolve([] as Event[]),
    c.query({ where: [["createdBy", "==", opts.uid]], orderBy: PAST, limit }),
  ]);
  const seen = new Set<string>();
  return [...byOrganizer, ...byCreator]
    .filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)))
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
}

const getEventBySlugCached = cachedRead(
  ["events-by-slug"],
  async (slug: string): Promise<Event | null> => {
    const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
    return rows[0] ?? null;
  },
  { tags: (slug) => [CACHE_TAGS.events, entityTag.event(slug)], revalidate: CACHE_TTL.feed },
);

export async function getEventBySlug(slug: string): Promise<Event | null> {
  return getEventBySlugCached(slug);
}
export async function getEvent(id: string): Promise<Event | null> {
  return (await col()).get(id);
}

const listFeaturedEventsCached = cachedRead(
  ["events-featured"],
  async (limit: number, nowBucket: string): Promise<EventPublic[]> => {
    const [{ items: upcoming }, { items: past }] = await Promise.all([
      runListEvents({
        scope: "upcoming",
        limit: Math.max(limit * 2, 12),
        status: "published",
        now: nowBucket,
      }),
      runListEvents({
        scope: "past",
        limit: Math.max(limit, 8),
        status: "published",
        now: nowBucket,
      }),
    ]);
    const seen = new Set<string>();
    const out: EventPublic[] = [];
    const push = (e: EventPublic) => {
      if (seen.has(e.id) || out.length >= limit) return;
      seen.add(e.id);
      out.push(e);
    };
    upcoming.filter((e) => e.featured).forEach(push);
    past.filter((e) => e.featured).forEach(push);
    upcoming.filter((e) => !e.featured).forEach(push);
    return out;
  },
  { tags: [CACHE_TAGS.events, CACHE_TAGS.eventsFeatured], revalidate: CACHE_TTL.feed },
);

/**
 * Landing carousel: featured public events first, then fill with upcoming.
 * Falls back to recent past featured items when the upcoming list is thin.
 */
export async function listFeaturedEvents(limit = 6): Promise<EventPublic[]> {
  return listFeaturedEventsCached(limit, timeBucketIso(CACHE_TTL.feed * 1000));
}

export async function getRegistration(
  eventId: string,
  uid: string,
): Promise<EventRegistration | null> {
  const c = await col();
  const row = await c.sub<EventRegistration & { id: string }>(eventId, "registrations").get(uid);
  if (!row) return null;
  const { id: _id, ...rest } = row;
  return rest;
}

export async function listRegistrations(
  eventId: string,
  limit = 500,
): Promise<EventRegistration[]> {
  const c = await col();
  const rows = await c
    .sub<EventRegistration & { id: string }>(eventId, "registrations")
    .query({ orderBy: [["registeredAt", "asc"]], limit });
  return rows.map(({ id: _id, ...r }) => r);
}

/** Atomic register: fails cleanly when full or already registered. */
export async function registerForEvent(
  eventId: string,
  reg: EventRegistration,
): Promise<"registered" | "waitlisted"> {
  const db = await getDb();
  const events = db.collection<Event>(COLLECTIONS.events);
  const regs = events.sub<EventRegistration & { id: string }>(eventId, "registrations");
  return db.transaction(async (tx) => {
    const ev = await tx.get(events, eventId);
    if (!ev) throw new (await import("@/lib/errors/app-error")).AppError("not-found", "Event");
    const existing = await tx.get(regs, reg.uid);
    if (existing && existing.status !== "cancelled")
      throw (await import("@/lib/errors/app-error")).blocked(
        "You're already registered for this event.",
      );
    const full = ev.capacity !== null && ev.registeredCount >= ev.capacity;
    const status = full ? "waitlisted" : "registered";
    tx.set(regs, reg.uid, { ...reg, status, id: reg.uid });
    if (!full) tx.update(events, eventId, { registeredCount: inc(1) });
    return status;
  });
}

export async function cancelRegistration(eventId: string, uid: string) {
  const db = await getDb();
  const events = db.collection<Event>(COLLECTIONS.events);
  const regs = events.sub<EventRegistration & { id: string }>(eventId, "registrations");
  await db.transaction(async (tx) => {
    const existing = await tx.get(regs, uid);
    if (!existing || existing.status === "cancelled") return;
    tx.update(regs, uid, { status: "cancelled" });
    if (existing.status === "registered") tx.update(events, eventId, { registeredCount: inc(-1) });
  });
}

export async function listMyRegistrations(uid: string, eventIds: string[]): Promise<Set<string>> {
  if (eventIds.length === 0) return new Set();
  const c = await col();
  const found = await Promise.all(
    eventIds.map(async (id) => {
      const r = await c.sub<EventRegistration & { id: string }>(id, "registrations").get(uid);
      return r && r.status !== "cancelled" ? id : null;
    }),
  );
  return new Set(found.filter((x): x is string => !!x));
}

export async function saveEvent(e: Event) {
  await (await col()).set(e.id, e);
}
export async function updateEvent(id: string, data: Partial<Event>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deleteEvent(id: string) {
  await (await col()).delete(id);
}
