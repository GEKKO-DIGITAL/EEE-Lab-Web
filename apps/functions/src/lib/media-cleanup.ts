import { MEDIA_KINDS } from "@eee/schemas";

export type OrphanMediaItem = {
  /** Logical app path, e.g. `media/event-cover/<id>.webp`. */
  path: string;
  createdAt?: string;
  metadata: Record<string, string>;
};

export type OrphanMediaPage = {
  items: OrphanMediaItem[];
  /** Opaque cursor for the next page within the current kind folder; omit when done. */
  nextCursor?: string;
};

/**
 * Lists one page of objects for a media kind folder (`event-cover`, …).
 * Supabase Storage lists one folder at a time; the runner walks every kind.
 */
export type OrphanMediaLister = (opts: {
  kind: string;
  limit: number;
  cursor?: string;
}) => Promise<OrphanMediaPage>;

/**
 * Re-check metadata then delete. Return `deleted` only when the object was
 * still uncommitted at delete time; `skipped` when a concurrent claim won.
 */
export type OrphanMediaDeleter = (item: OrphanMediaItem) => Promise<"deleted" | "skipped">;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REMOVALS_PER_RUN = 5000;
const PAGE_SIZE = 400;

const CLEANUP_MEDIA_KINDS = [...MEDIA_KINDS, "person-cv"] as const;

/**
 * Pure runner for `cleanupOrphanMediaDaily`: walks each media kind folder (including `person-cv`)
 * and deletes objects with `committed === "false"` older than 24 hours. The deleter
 * must re-validate (or use an equivalent CAS) so a file committed during the
 * scan is never removed.
 */
export async function runOrphanMediaCleanup(
  listPage: OrphanMediaLister,
  deleteItem: OrphanMediaDeleter,
  nowMs: number = Date.now(),
): Promise<{ removed: number; cutoff: string }> {
  const cutoffMs = nowMs - DAY_MS;
  const cutoff = new Date(cutoffMs).toISOString();
  let removed = 0;

  for (const kind of CLEANUP_MEDIA_KINDS) {
    let cursor: string | undefined;
    do {
      const page = await listPage({ kind, limit: PAGE_SIZE, cursor });
      for (const item of page.items) {
        if (item.metadata.committed !== "false") continue;
        const createdMs = item.createdAt ? Date.parse(item.createdAt) : Number.NaN;
        if (!Number.isFinite(createdMs) || createdMs >= cutoffMs) continue;

        const result = await deleteItem(item);
        if (result === "deleted") {
          removed++;
          if (removed >= MAX_REMOVALS_PER_RUN) {
            return { removed, cutoff };
          }
        }
      }
      cursor = page.nextCursor;
    } while (cursor);
  }

  return { removed, cutoff };
}
