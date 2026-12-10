import { describe, expect, it, vi } from "vitest";

import {
  runOrphanMediaCleanup,
  type OrphanMediaDeleter,
  type OrphanMediaItem,
  type OrphanMediaLister,
} from "./media-cleanup";

function mkItem(path: string, opts: { committed?: string; createdAt?: string }): OrphanMediaItem {
  return {
    path,
    createdAt: opts.createdAt,
    metadata: opts.committed !== undefined ? { committed: opts.committed } : {},
  };
}

describe("runOrphanMediaCleanup (cleanupOrphanMediaDaily)", () => {
  it("deletes only uncommitted uploads older than 24 hours across kinds and preserves committed or fresh files", async () => {
    const nowMs = Date.parse("2026-11-30T04:30:00.000Z");
    const oldTs = new Date(nowMs - 25 * 60 * 60 * 1000).toISOString();
    const freshTs = new Date(nowMs - 2 * 60 * 60 * 1000).toISOString();

    const oldOrphan1 = mkItem("media/event-cover/old1.webp", {
      committed: "false",
      createdAt: oldTs,
    });
    const oldCommitted = mkItem("media/event-cover/committed.webp", {
      committed: "true",
      createdAt: oldTs,
    });
    const freshOrphan = mkItem("media/event-cover/fresh.webp", {
      committed: "false",
      createdAt: freshTs,
    });
    const oldOrphan2 = mkItem("media/news-cover/old2.webp", {
      committed: "false",
      createdAt: oldTs,
    });
    const noTimestamp = mkItem("media/news-cover/nots.webp", { committed: "false" });

    const deleted = new Set<string>();
    const listPage: OrphanMediaLister = async ({ kind }) => {
      if (kind === "event-cover") {
        return { items: [oldOrphan1, oldCommitted, freshOrphan] };
      }
      if (kind === "news-cover") {
        return { items: [oldOrphan2, noTimestamp] };
      }
      return { items: [] };
    };
    const deleteItem: OrphanMediaDeleter = async (item) => {
      deleted.add(item.path);
      return "deleted";
    };

    const result = await runOrphanMediaCleanup(listPage, deleteItem, nowMs);

    expect(result.removed).toBe(2);
    expect(deleted.has(oldOrphan1.path)).toBe(true);
    expect(deleted.has(oldOrphan2.path)).toBe(true);
    expect(deleted.has(oldCommitted.path)).toBe(false);
    expect(deleted.has(freshOrphan.path)).toBe(false);
    expect(deleted.has(noTimestamp.path)).toBe(false);
  });

  it("counts only successful deletes when a concurrent claim causes skip", async () => {
    const nowMs = Date.parse("2026-11-30T04:30:00.000Z");
    const oldTs = new Date(nowMs - 25 * 60 * 60 * 1000).toISOString();
    const concurrent = mkItem("media/gallery-photo/race.webp", {
      committed: "false",
      createdAt: oldTs,
    });
    const orphan = mkItem("media/gallery-photo/orphan.webp", {
      committed: "false",
      createdAt: oldTs,
    });

    const deleteItem = vi.fn<OrphanMediaDeleter>(async (item) =>
      item.path === concurrent.path ? "skipped" : "deleted",
    );

    const result = await runOrphanMediaCleanup(
      async ({ kind }) =>
        kind === "gallery-photo" ? { items: [concurrent, orphan] } : { items: [] },
      deleteItem,
      nowMs,
    );

    expect(result.removed).toBe(1);
    expect(deleteItem).toHaveBeenCalledTimes(2);
  });

  it("purges uncommitted person-cv PDFs older than 24 hours", async () => {
    const nowMs = Date.parse("2026-11-30T04:30:00.000Z");
    const oldTs = new Date(nowMs - 25 * 60 * 60 * 1000).toISOString();
    const oldCv = mkItem("media/person-cv/orphan-cv.pdf", {
      committed: "false",
      createdAt: oldTs,
    });
    const committedCv = mkItem("media/person-cv/committed-cv.pdf", {
      committed: "true",
      createdAt: oldTs,
    });

    const deleted = new Set<string>();
    const result = await runOrphanMediaCleanup(
      async ({ kind }) => (kind === "person-cv" ? { items: [oldCv, committedCv] } : { items: [] }),
      async (item) => {
        deleted.add(item.path);
        return "deleted";
      },
      nowMs,
    );

    expect(result.removed).toBe(1);
    expect(deleted.has(oldCv.path)).toBe(true);
    expect(deleted.has(committedCv.path)).toBe(false);
  });
});
