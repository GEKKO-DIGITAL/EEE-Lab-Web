import {
  getDhakaYear,
  isExtensionPauseActive,
  shouldAutoTransitionStudent,
  type GraduationRequest,
} from "./graduation";
import type { Person } from "./person";
import type { User } from "./user";

export const GRADUATION_TRANSITION_PAGE_SIZE = 400;
export const GRADUATION_TRANSITION_MAX_DOCS = 5000;

export type GraduationTransitionUpdate = {
  person: Person;
  personId: string;
  closePendingRequest: { existingNote: string | null } | null;
  promoteUserUid: string | null;
};

export type GraduationAuthSyncTarget = {
  uid: string;
  tenantId: string;
  status: User["status"];
  personId: string;
};

/** A user flagged `authClaimsSyncPending`, as read back from storage (role may have changed since). */
export type PendingAuthSyncUser = {
  uid: string;
  tenantId: string;
  status: User["status"];
  role: User["role"];
  personId: string | null;
};

/** Auth calls are network-bound; a small pool keeps a year-end run inside the function timeout. */
export const GRADUATION_AUTH_SYNC_CONCURRENCY = 10;

/** The Firebase Auth account no longer exists, so retrying can never succeed. */
export function isAuthUserNotFound(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: unknown }).code === "auth/user-not-found"
  );
}

async function mapWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export type GraduationTransitionPreview = {
  currentYear: number;
  overdueCount: number;
  eligibleCount: number;
  pausedCount: number;
};

export type GraduationTransitionSummary = {
  currentYear: number;
  transitionedPeople: number;
  transitionedAccounts: number;
  pausedExtensions: number;
  closedRequests: number;
  skippedAuthSync: number;
  retriedAuthSync: number;
  /** Retry flags cleared without a sync: role changed since, or the Auth account is gone. */
  droppedAuthSync: number;
};

export type GraduationTransitionDeps = {
  fetchOverduePage: (
    currentYear: number,
    cursor: unknown,
    limit: number,
  ) => Promise<{ people: Person[]; nextCursor: unknown; hasMore: boolean }>;
  fetchRequests: (personIds: string[]) => Promise<Map<string, GraduationRequest>>;
  fetchUsers: (uids: string[]) => Promise<Map<string, User>>;
  applyTransitions: (updates: GraduationTransitionUpdate[], nowIso: string) => Promise<void>;
  syncAuthForAlumni: (target: GraduationAuthSyncTarget) => Promise<void>;
  /**
   * Optional retry queue: cursor-page users whose previous Auth claims sync failed.
   * Paging (not a single window) stops permanently failing users from starving the rest.
   */
  fetchPendingAuthSyncUsers?: (
    limit: number,
    cursor: unknown,
  ) => Promise<{ users: PendingAuthSyncUser[]; nextCursor: unknown; hasMore: boolean }>;
  /** Optional retry queue cleanup: clear `authClaimsSyncPending` once Auth claims sync succeeds. */
  clearAuthSyncPending?: (uid: string) => Promise<void>;
  /** Optional error hook for structured logging without coupling `@eee/schemas` to a logger. */
  onAuthSyncError?: (uid: string, error: unknown) => void;
};

/**
 * Dry-run preview across all overdue students using the same cursor-paginated scan
 * as `runGraduatedStudentsTransition` (no writes).
 */
export async function previewGraduatedStudentsTransition(
  deps: Pick<GraduationTransitionDeps, "fetchOverduePage" | "fetchRequests">,
  now: Date = new Date(),
): Promise<GraduationTransitionPreview> {
  const currentYear = getDhakaYear(now);
  let cursor: unknown = null;
  let scanned = 0;
  let overdueCount = 0;
  let eligibleCount = 0;
  let pausedCount = 0;

  while (scanned < GRADUATION_TRANSITION_MAX_DOCS) {
    const page = await deps.fetchOverduePage(currentYear, cursor, GRADUATION_TRANSITION_PAGE_SIZE);
    if (page.people.length === 0) break;
    scanned += page.people.length;
    overdueCount += page.people.length;

    const requests = await deps.fetchRequests(page.people.map((p) => p.id));
    for (const person of page.people) {
      const req = requests.get(person.id) ?? null;
      if (shouldAutoTransitionStudent(person, req, now)) {
        eligibleCount++;
      } else if (
        person.graduationYear !== null &&
        isExtensionPauseActive(person.graduationYear, req, now)
      ) {
        pausedCount++;
      }
    }

    if (!page.hasMore) break;
    cursor = page.nextCursor;
  }

  return { currentYear, overdueCount, eligibleCount, pausedCount };
}

/**
 * Authoritative idempotent alumni transition pass shared by both the nightly Cloud
 * Function (`transitionGraduatedStudentsDaily`) and the Master Control manual trigger.
 * Cursor-pages overdue students in batches of 400 (up to 5,000 per run), promotes
 * eligible students atomically via the caller's batch adapter, and retries any
 * previously failed Firebase Auth custom-claim syncs.
 */
export async function runGraduatedStudentsTransition(
  deps: GraduationTransitionDeps,
  now: Date = new Date(),
): Promise<GraduationTransitionSummary> {
  const currentYear = getDhakaYear(now);
  const nowIso = now.toISOString();

  let cursor: unknown = null;
  let scanned = 0;
  let transitionedPeople = 0;
  let transitionedAccounts = 0;
  let pausedExtensions = 0;
  let closedRequests = 0;
  let skippedAuthSync = 0;
  let retriedAuthSync = 0;
  let droppedAuthSync = 0;

  /** Sync one account; a vanished Auth user can never succeed, so its flag is dropped. */
  const syncOne = async (target: GraduationAuthSyncTarget, isRetry: boolean) => {
    try {
      await deps.syncAuthForAlumni(target);
      await deps.clearAuthSyncPending?.(target.uid);
      if (isRetry) retriedAuthSync++;
    } catch (err) {
      deps.onAuthSyncError?.(target.uid, err);
      if (isAuthUserNotFound(err)) {
        try {
          await deps.clearAuthSyncPending?.(target.uid);
          droppedAuthSync++;
          return;
        } catch (clearErr) {
          deps.onAuthSyncError?.(target.uid, clearErr);
        }
      }
      skippedAuthSync++;
    }
  };

  // 1. Drain any previously failed Auth custom-claim syncs so transient Auth errors self-heal.
  if (deps.fetchPendingAuthSyncUsers) {
    let pendingCursor: unknown = null;
    let pendingScanned = 0;
    while (pendingScanned < GRADUATION_TRANSITION_MAX_DOCS) {
      const page = await deps.fetchPendingAuthSyncUsers(
        GRADUATION_TRANSITION_PAGE_SIZE,
        pendingCursor,
      );
      if (page.users.length === 0) break;
      pendingScanned += page.users.length;
      await mapWithConcurrency(page.users, GRADUATION_AUTH_SYNC_CONCURRENCY, async (u) => {
        // Role changed since the flag was set (e.g. promoted to teacher): nothing to sync.
        if (u.role !== "alumni" || !u.personId) {
          try {
            await deps.clearAuthSyncPending?.(u.uid);
            droppedAuthSync++;
          } catch (err) {
            skippedAuthSync++;
            deps.onAuthSyncError?.(u.uid, err);
          }
          return;
        }
        await syncOne(
          { uid: u.uid, tenantId: u.tenantId, status: u.status, personId: u.personId },
          true,
        );
      });
      if (!page.hasMore) break;
      pendingCursor = page.nextCursor;
    }
  }

  // 2. Scan overdue students in cursor-paginated batches.
  while (scanned < GRADUATION_TRANSITION_MAX_DOCS) {
    const page = await deps.fetchOverduePage(currentYear, cursor, GRADUATION_TRANSITION_PAGE_SIZE);
    if (page.people.length === 0) break;
    scanned += page.people.length;

    const personIds = page.people.map((p) => p.id);
    const uids = Array.from(
      new Set(page.people.map((p) => p.userUid).filter((u): u is string => Boolean(u))),
    );
    const [requests, users] = await Promise.all([
      deps.fetchRequests(personIds),
      deps.fetchUsers(uids),
    ]);

    const updates: GraduationTransitionUpdate[] = [];
    const authTargets: GraduationAuthSyncTarget[] = [];

    for (const person of page.people) {
      const req = requests.get(person.id) ?? null;
      if (!shouldAutoTransitionStudent(person, req, now)) {
        if (
          person.graduationYear !== null &&
          isExtensionPauseActive(person.graduationYear, req, now)
        ) {
          pausedExtensions++;
        }
        continue;
      }

      const linkedUser = person.userUid ? (users.get(person.userUid) ?? null) : null;
      // Only promote accounts currently holding the `student` role; never demote staff/admins.
      const shouldPromoteAccount = Boolean(linkedUser && linkedUser.role === "student");

      updates.push({
        person,
        personId: person.id,
        closePendingRequest:
          req && req.status === "pending" ? { existingNote: req.reviewNote } : null,
        promoteUserUid: shouldPromoteAccount && linkedUser ? linkedUser.uid : null,
      });

      if (shouldPromoteAccount && linkedUser) {
        authTargets.push({
          uid: linkedUser.uid,
          tenantId: linkedUser.tenantId,
          status: linkedUser.status,
          personId: person.id,
        });
      }
    }

    if (updates.length > 0) {
      await deps.applyTransitions(updates, nowIso);
      transitionedPeople += updates.length;
      closedRequests += updates.filter((u) => u.closePendingRequest !== null).length;
      transitionedAccounts += authTargets.length;
    }

    await mapWithConcurrency(authTargets, GRADUATION_AUTH_SYNC_CONCURRENCY, (target) =>
      syncOne(target, false),
    );

    if (!page.hasMore) break;
    cursor = page.nextCursor;
  }

  return {
    currentYear,
    transitionedPeople,
    transitionedAccounts,
    pausedExtensions,
    closedRequests,
    skippedAuthSync,
    retriedAuthSync,
    droppedAuthSync,
  };
}
