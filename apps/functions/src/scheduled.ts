import { COLLECTIONS, type PublicStats } from "@eee/schemas";
import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";

import { app, commitInChunks, db } from "./lib/admin";
import { writeSystemAudit } from "./lib/audit";
import { createFirestoreGraduationDeps, runGraduatedStudentsTransition } from "./lib/graduation";
import { runOrphanMediaCleanup } from "./lib/media-cleanup";
import { purgeExpiredNotifications } from "./lib/notifications";
import { SEARCH_SOURCES, syncSearchDoc } from "./lib/search-sync";
import { computeStats, readStats, writeStats } from "./lib/stats";

const DAY = 86_400_000;

/** Delete every doc matched by `build` in pages; returns the number removed. */
async function purge(
  col: string,
  build: (q: FirebaseFirestore.Query) => FirebaseFirestore.Query,
  max = 5000,
) {
  let removed = 0;
  while (removed < max) {
    const snap = await build(db().collection(col)).limit(400).get();
    if (snap.empty) break;
    await commitInChunks(snap.docs.map((d) => (b) => b.delete(d.ref)));
    removed += snap.size;
    if (snap.size < 400) break;
  }
  return removed;
}

/**
 * Hourly self-heal for the landing-page numbers. Trigger-driven increments
 * can drift (retries, bulk imports, manual edits); this restores the truth.
 */
export const recomputeStatsHourly = onSchedule(
  { schedule: "every 60 minutes", timeZone: "Asia/Dhaka" },
  async () => {
    const [fresh, current] = await Promise.all([computeStats(), readStats()]);
    await writeStats(fresh);

    const keys = Object.keys(fresh).filter((k) => k !== "updatedAt") as Array<
      Exclude<keyof PublicStats, "updatedAt">
    >;
    const drift = Object.fromEntries(
      keys
        .filter((k) => (current?.[k] ?? 0) !== fresh[k])
        .map((k) => [k, { from: current?.[k] ?? 0, to: fresh[k] }]),
    );
    if (Object.keys(drift).length > 0) {
      logger.warn("[stats] drift corrected", drift);
      await writeSystemAudit({
        action: "stats.self-heal",
        targetType: "stats",
        targetId: "public",
        targetLabel: "Public stats",
        diff: drift,
      });
    } else {
      logger.info("[stats] in sync", fresh);
    }
  },
);

/**
 * Invites are single-use and expire after 7 days; the record is kept a further
 * 30 days so admins can still see who was invited, then removed.
 */
export const cleanupInvitesDaily = onSchedule(
  { schedule: "every day 03:00", timeZone: "Asia/Dhaka" },
  async () => {
    const cutoff = new Date(Date.now() - 30 * DAY).toISOString();
    const removed = await purge(COLLECTIONS.invites, (q) =>
      q.where("expiresAt", "<", cutoff).orderBy("expiresAt", "asc"),
    );
    logger.info("[invites] cleanup", { removed, cutoff });
    if (removed > 0) {
      await writeSystemAudit({
        action: "invites.cleanup",
        targetType: "invite",
        targetLabel: `${removed} expired invites`,
        diff: { removed, cutoff },
      });
    }
  },
);

/**
 * Audit retention. Entries carry an ISO `expiresAt` (365 days); because the
 * app stores dates as strings (not Firestore Timestamps), native TTL cannot be
 * used, so this job enforces retention instead.
 */
export const purgeAuditLogsDaily = onSchedule(
  { schedule: "every day 03:30", timeZone: "Asia/Dhaka" },
  async () => {
    const now = new Date().toISOString();
    const removed = await purge(
      COLLECTIONS.auditLogs,
      (q) => q.where("expiresAt", "<", now).orderBy("expiresAt", "asc"),
      20_000,
    );
    logger.info("[audit] retention purge", { removed });
  },
);

/**
 * Notification retention (90 days). Purges expired direct and broadcast
 * notification documents in bounded batches.
 */
export const purgeNotificationsDaily = onSchedule(
  { schedule: "every day 03:45", timeZone: "Asia/Dhaka" },
  async () => {
    const now = new Date().toISOString();
    const { removedDirect, removedBroadcast } = await purgeExpiredNotifications(now);
    logger.info("[notifications] retention purge", { removedDirect, removedBroadcast });
  },
);

/**
 * Search index repair: re-projects anything touched in the last 25 hours in
 * case a trigger delivery was missed. Cheap because it only reads recent docs.
 */
export const repairSearchIndexDaily = onSchedule(
  { schedule: "every day 04:00", timeZone: "Asia/Dhaka" },
  async () => {
    const since = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    let touched = 0;
    for (const source of Object.keys(SEARCH_SOURCES) as Array<keyof typeof SEARCH_SOURCES>) {
      const snap = await db()
        .collection(source)
        .where("updatedAt", ">=", since)
        .orderBy("updatedAt", "asc")
        .limit(2000)
        .get();
      for (const d of snap.docs) {
        await syncSearchDoc(source, { ...d.data(), id: d.id }, d.id);
        touched++;
      }
    }
    logger.info("[search] repair pass", { since, touched });
  },
);

/**
 * Orphan media cleanup: removes compressed uploads under `media/` that were
 * never committed by a form save and are older than 24 hours.
 */
export const cleanupOrphanMediaDaily = onSchedule(
  { schedule: "every day 04:30", timeZone: "Asia/Dhaka", timeoutSeconds: 300 },
  async () => {
    const { getStorage } = await import("firebase-admin/storage");
    const bucket = getStorage(app()).bucket();
    const { removed, cutoff } = await runOrphanMediaCleanup(async (opts) => {
      const [files, nextQuery] = await bucket.getFiles(opts);
      return [files, nextQuery as { pageToken?: unknown } | undefined];
    });

    logger.info("[media] orphan cleanup", { removed, cutoff });
    if (removed > 0) {
      await writeSystemAudit({
        action: "media.cleanup",
        targetType: "media",
        targetLabel: `${removed} uncommitted uploads`,
        diff: { removed, cutoff },
      });
    }
  },
);

/**
 * Automated Alumni transition: runs daily on Cloud Run / Cloud Scheduler at
 * 02:00 Asia/Dhaka. Moves students whose expected graduation year is strictly
 * before the current Dhaka year into Alumni, syncs linked student login roles
 * and Auth claims (retrying any previously deferred Auth syncs), and respects
 * active pending year-gap extensions up to the fixed 60-day calendar backstop.
 */
export const transitionGraduatedStudentsDaily = onSchedule(
  { schedule: "every day 02:00", timeZone: "Asia/Dhaka", timeoutSeconds: 540 },
  async () => {
    const summary = await runGraduatedStudentsTransition(createFirestoreGraduationDeps());
    logger.info("[graduation] daily alumni transition", summary);
    if (summary.transitionedPeople > 0 || summary.retriedAuthSync > 0) {
      await writeSystemAudit({
        action: "people.alumni-transition",
        targetType: "person",
        targetId: `year-${summary.currentYear}`,
        targetLabel: `${summary.transitionedPeople} students transitioned to Alumni`,
        diff: summary,
      });
    }
  },
);
