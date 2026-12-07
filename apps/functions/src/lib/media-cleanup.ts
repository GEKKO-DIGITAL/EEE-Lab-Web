export type StorageFileLike = {
  metadata?: {
    timeCreated?: string;
    metageneration?: string | number;
    metadata?: Record<string, string | number | boolean | null | undefined>;
  };
  delete: (opts?: {
    ignoreNotFound?: boolean;
    preconditionOpts?: { ifMetagenerationMatch?: number };
  }) => Promise<unknown>;
};

export type BucketPageFetcher = (opts: {
  prefix: string;
  maxResults: number;
  autoPaginate: false;
  pageToken?: string;
}) => Promise<[StorageFileLike[], { pageToken?: unknown } | null | undefined]>;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REMOVALS_PER_RUN = 5000;

/**
 * Pure runner for `cleanupOrphanMediaDaily`: scans `media/` pages and deletes
 * objects with `committed === "false"` older than 24 hours. Passes GCS
 * `ifMetagenerationMatch` so a file committed concurrently during the scan is never deleted.
 */
export async function runOrphanMediaCleanup(
  getFiles: BucketPageFetcher,
  nowMs: number = Date.now(),
): Promise<{ removed: number; cutoff: string }> {
  const cutoffMs = nowMs - DAY_MS;
  const cutoff = new Date(cutoffMs).toISOString();
  let pageToken: string | undefined;
  let removed = 0;

  do {
    const [files, nextQuery] = await getFiles({
      prefix: "media/",
      maxResults: 400,
      autoPaginate: false,
      pageToken,
    });
    for (const file of files) {
      const meta = file.metadata;
      const custom = meta?.metadata ?? {};
      const createdMs = meta?.timeCreated ? Date.parse(meta.timeCreated) : Number.NaN;
      if (custom.committed === "false" && Number.isFinite(createdMs) && createdMs < cutoffMs) {
        const metageneration =
          meta?.metageneration !== undefined ? Number(meta.metageneration) : undefined;
        try {
          await file.delete({
            ignoreNotFound: true,
            ...(metageneration !== undefined && Number.isFinite(metageneration)
              ? { preconditionOpts: { ifMetagenerationMatch: metageneration } }
              : {}),
          });
          removed++;
          if (removed >= MAX_REMOVALS_PER_RUN) break;
        } catch (err) {
          const code =
            typeof err === "object" && err !== null ? (err as { code?: unknown }).code : null;
          // 412 Precondition Failed means the file was committed concurrently; skip safely.
          if (code !== 412) throw err;
        }
      }
    }
    pageToken =
      nextQuery && typeof nextQuery.pageToken === "string" ? nextQuery.pageToken : undefined;
  } while (pageToken && removed < MAX_REMOVALS_PER_RUN);

  return { removed, cutoff };
}
