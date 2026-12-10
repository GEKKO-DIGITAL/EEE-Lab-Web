/**
 * Cloud Functions for the EEE platform.
 *
 * All user-facing writes happen in the Next.js app through the Admin SDK; the
 * functions here are the background half of the system:
 *
 *  - Firestore triggers keep the `searchDocs` index and the public counters in
 *    step with every write, and fan a renamed person out to embedded copies.
 *  - Scheduled jobs self-heal stats, enforce retention, and repair the index.
 *  - The Auth trigger tidies up after an account is deleted.
 *
 * Deploy with `pnpm --filter @eee/functions deploy`; run locally with `serve`.
 */
import { setGlobalOptions } from "firebase-functions/v2";

setGlobalOptions({
  region: "asia-south1",
  // No function here is meant to be called from the internet: they are Firestore/Auth/
  // scheduled triggers only. Internal-only ingress keeps the underlying Cloud Run services
  // unreachable from the public internet (Eventarc and Cloud Scheduler still deliver).
  ingressSettings: "ALLOW_INTERNAL_ONLY",
  maxInstances: 10,
  memory: "256MiB",
  timeoutSeconds: 120,
});

export {
  onPersonWritten,
  onPaperWritten,
  onEventWritten,
  onProjectWritten,
  onResearchAreaWritten,
  onNewsWritten,
  onOpportunityWritten,
  onAchievementWritten,
} from "./triggers/firestore";
export { onAuthUserDeleted } from "./triggers/auth";
export {
  recomputeStatsHourly,
  cleanupInvitesDaily,
  purgeAuditLogsDaily,
  purgeNotificationsDaily,
  repairSearchIndexDaily,
  cleanupOrphanMediaDaily,
  transitionGraduatedStudentsDaily,
} from "./scheduled";
