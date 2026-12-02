import {
  achievementToSearchDoc,
  eventToSearchDoc,
  newsToSearchDoc,
  opportunityToSearchDoc,
  paperToSearchDoc,
  personToSearchDoc,
  projectToSearchDoc,
  researchAreaToSearchDoc,
} from "@eee/search";
import {
  audienceToRoleRooms,
  COLLECTIONS,
  DEFAULT_TENANT_ID,
  notificationExpiresAt,
  type BroadcastNotification,
  type NotificationState,
  type SearchDoc,
  type UserNotification,
} from "@eee/schemas";

import type { Db, WithId } from "@/lib/db/types";

import { generateDataset, type Dataset } from "./generate";

const BATCH_SIZE = 400;

async function writeAll<T extends WithId>(db: Db, path: string, rows: T[]) {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = db.batch();
    const col = db.collection<T>(path);
    for (const row of rows.slice(i, i + BATCH_SIZE)) batch.set(col, row.id, row);
    await batch.commit();
  }
}

/**
 * Seed any Db (memory or Firestore) with the deterministic dataset.
 * Idempotent: same ids every run, so re-seeding overwrites in place.
 */
export async function seedDatabase(db: Db, opts: { log?: boolean; dataset?: Dataset } = {}) {
  const log = opts.log ? (m: string) => console.info(`[seed] ${m}`) : () => {};
  const d = opts.dataset ?? generateDataset();
  const now = db.now();

  await writeAll(db, COLLECTIONS.researchAreas, d.researchAreas);
  log(`research areas: ${d.researchAreas.length}`);

  await writeAll(db, COLLECTIONS.people, d.people);
  log(`people: ${d.people.length}`);

  await writeAll(
    db,
    COLLECTIONS.users,
    d.users.map((u) => ({ ...u, id: u.uid })),
  );
  log(`users: ${d.users.length}`);

  await writeAll(db, COLLECTIONS.papers, d.papers);
  await writeAll(db, COLLECTIONS.events, d.events);
  await writeAll(db, COLLECTIONS.news, d.news);
  await writeAll(db, COLLECTIONS.projects, d.projects);
  await writeAll(db, COLLECTIONS.achievements, d.achievements);
  await writeAll(db, COLLECTIONS.opportunities, d.opportunities);
  await writeAll(db, COLLECTIONS.messages, d.messages);
  await writeAll(db, COLLECTIONS.auditLogs, d.auditLogs);
  log("content collections written");

  for (const album of d.albums) {
    const { photos, ...doc } = album;
    await db.collection(COLLECTIONS.galleryAlbums).set(doc.id, doc);
    await writeAll(db, `${COLLECTIONS.galleryAlbums}/${doc.id}/photos`, photos);
  }
  log(`albums: ${d.albums.length}`);

  await db.collection(COLLECTIONS.stats).set("public", { ...d.stats });
  await db.collection(COLLECTIONS.settings).set("site", { ...d.settings });

  const searchDocs: SearchDoc[] = [
    ...d.people.map((p) => personToSearchDoc(p, now)),
    ...d.papers.map((p) => paperToSearchDoc(p, now)),
    ...d.events.map((e) => eventToSearchDoc(e, now)),
    ...d.news.map((n) => newsToSearchDoc(n, now)),
    ...d.projects.map((p) => projectToSearchDoc(p, now)),
    ...d.researchAreas.map((r) => researchAreaToSearchDoc(r, now)),
    ...d.opportunities.map((o) => opportunityToSearchDoc(o, now)),
    ...d.achievements.map((a) => achievementToSearchDoc(a, now)),
  ].filter((x): x is SearchDoc => x !== null);
  await writeAll(db, COLLECTIONS.searchDocs, searchDocs);
  log(`search docs: ${searchDocs.length}`);

  // Deterministic sample notifications strictly for Student, Alumni, and Teacher demo accounts.
  const firstNews = d.news.find((n) => n.status === "published");
  const firstEvent = d.events.find((e) => e.status === "published");
  const seededDirect: UserNotification[] = [
    {
      id: "seed-notif-student-1",
      tenantId: DEFAULT_TENANT_ID,
      recipientUid: "demo-student",
      type: "project.reviewed",
      category: "project",
      title: "Project feedback ready",
      body: "Your supervisor posted review notes on your capstone submission.",
      href: "/portal/projects",
      actorName: "Faculty Supervisor",
      dedupeKey: "seed:student:project-review",
      read: false,
      readAt: null,
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    },
    {
      id: "seed-notif-alumni-1",
      tenantId: DEFAULT_TENANT_ID,
      recipientUid: "demo-alumni",
      type: "opportunity.published",
      category: "opportunity",
      title: "Opportunity approved and published",
      body: "Your posted engineering internship is now visible to EEE students and alumni.",
      href: "/portal/opportunities",
      actorName: "EEE Office",
      dedupeKey: "seed:alumni:opp-published",
      read: false,
      readAt: null,
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    },
    {
      id: "seed-notif-teacher-1",
      tenantId: DEFAULT_TENANT_ID,
      recipientUid: "demo-teacher",
      type: "project.submitted",
      category: "project",
      title: "Project submitted for review",
      body: "A student team submitted a new thesis project awaiting your review.",
      href: "/portal/teach/reviews",
      actorName: "EEE Student",
      dedupeKey: "seed:teacher:project-submit",
      read: false,
      readAt: null,
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    },
  ];
  const seededBroadcasts: BroadcastNotification[] = [
    {
      id: "seed-broadcast-news-1",
      tenantId: DEFAULT_TENANT_ID,
      targetRooms: audienceToRoleRooms("public"),
      excludeUid: null,
      type: "news.published",
      category: "news",
      title: firstNews ? firstNews.title : "Department notice published",
      body: firstNews?.excerpt ?? "Check the latest notice from the Department of EEE.",
      href: firstNews ? `/portal/news/${firstNews.slug}` : "/portal/news",
      actorName: "Department of EEE",
      dedupeKey: "seed:broadcast:news",
      createdAt: now,
      expiresAt: notificationExpiresAt(now),
    },
    ...(firstEvent
      ? [
          {
            id: "seed-broadcast-event-1",
            tenantId: DEFAULT_TENANT_ID,
            targetRooms: audienceToRoleRooms(firstEvent.audience),
            excludeUid: null,
            type: "event.published" as const,
            category: "event" as const,
            title: `Upcoming event: ${firstEvent.title}`,
            body: firstEvent.summary ?? "Registration is open in the member portal.",
            href: `/portal/events/${firstEvent.slug}`,
            actorName: "Department of EEE",
            dedupeKey: "seed:broadcast:event",
            createdAt: now,
            expiresAt: notificationExpiresAt(now),
          },
        ]
      : []),
  ];
  const earlier = new Date(Date.parse(now) - 86_400_000).toISOString();
  const seededStates: NotificationState[] = ["demo-student", "demo-alumni", "demo-teacher"].map(
    (uid) => ({
      id: uid,
      tenantId: DEFAULT_TENANT_ID,
      directUnreadCount: 1,
      broadcastReadBefore: earlier,
      readBroadcastIds: [],
      readBroadcastEntries: [],
      registeredEventIds: [],
      updatedAt: now,
    }),
  );
  await writeAll(db, COLLECTIONS.userNotifications, seededDirect);
  await writeAll(db, COLLECTIONS.broadcastNotifications, seededBroadcasts);
  await writeAll(db, COLLECTIONS.notificationState, seededStates);
  log("seed notifications written");

  return d;
}
