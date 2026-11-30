import { describe, expect, it, vi } from "vitest";

import { runOrphanMediaCleanup, type StorageFileLike } from "./media-cleanup";

function mkFile(
  id: string,
  opts: { committed?: string; timeCreated?: string },
): StorageFileLike & { id: string; deleted: boolean } {
  const file = {
    id,
    deleted: false,
    metadata: {
      timeCreated: opts.timeCreated,
      metadata: opts.committed !== undefined ? { committed: opts.committed } : {},
    },
    delete: vi.fn(async () => {
      file.deleted = true;
    }),
  };
  return file;
}

describe("runOrphanMediaCleanup (cleanupOrphanMediaDaily)", () => {
  it("deletes only uncommitted uploads older than 24 hours across pages and preserves committed or fresh files", async () => {
    const nowMs = Date.parse("2026-11-30T04:30:00.000Z");
    const oldTs = new Date(nowMs - 25 * 60 * 60 * 1000).toISOString();
    const freshTs = new Date(nowMs - 2 * 60 * 60 * 1000).toISOString();

    const oldOrphan1 = mkFile("old-orphan-1", { committed: "false", timeCreated: oldTs });
    const oldCommitted = mkFile("old-committed", { committed: "true", timeCreated: oldTs });
    const freshOrphan = mkFile("fresh-orphan", { committed: "false", timeCreated: freshTs });
    const oldOrphan2 = mkFile("old-orphan-2", { committed: "false", timeCreated: oldTs });
    const noTimestamp = mkFile("no-timestamp", { committed: "false" });

    const getFiles = vi.fn(async ({ pageToken }: { pageToken?: string }) => {
      if (!pageToken) {
        return [[oldOrphan1, oldCommitted, freshOrphan], { pageToken: "page-2" }] as const;
      }
      return [[oldOrphan2, noTimestamp], undefined] as const;
    });

    const result = await runOrphanMediaCleanup(async (opts) => {
      const [files, next] = await getFiles(opts);
      return [[...files], next];
    }, nowMs);

    expect(result.removed).toBe(2);
    expect(oldOrphan1.deleted).toBe(true);
    expect(oldOrphan2.deleted).toBe(true);
    expect(oldCommitted.deleted).toBe(false);
    expect(freshOrphan.deleted).toBe(false);
    expect(noTimestamp.deleted).toBe(false);
    expect(getFiles).toHaveBeenCalledTimes(2);
  });

  it("ignores HTTP 412 precondition failures when an object is committed concurrently during cleanup", async () => {
    const nowMs = Date.parse("2026-11-30T04:30:00.000Z");
    const oldTs = new Date(nowMs - 25 * 60 * 60 * 1000).toISOString();
    const deleteFn = vi.fn(async () => {
      throw Object.assign(new Error("Precondition Failed"), { code: 412 });
    });
    const concurrentFile: StorageFileLike = {
      metadata: {
        timeCreated: oldTs,
        metageneration: "1",
        metadata: { committed: "false" },
      },
      delete: deleteFn,
    };

    const result = await runOrphanMediaCleanup(async () => [[concurrentFile], undefined], nowMs);
    expect(result.removed).toBe(0);
    expect(deleteFn).toHaveBeenCalledWith({
      ignoreNotFound: true,
      preconditionOpts: { ifMetagenerationMatch: 1 },
    });
  });
});
