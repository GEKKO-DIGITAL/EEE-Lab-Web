import { describe, expect, it, vi } from "vitest";

import { AppError } from "@/lib/errors/app-error";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: { DATA_SOURCE: "memory" } }));

import { mediaPathOf, objectMeta, putObject, readObject } from "@/lib/storage";
import { claimUploadedMedia, dropMediaObject, withCoverUpdate, withUploadedMedia } from "./commit";

describe("media commit & ownership", () => {
  it("claims an owned upload once, marks it committed, and rejects double-commit hijacking", async () => {
    const id = "abcdefghij1234567890ab";
    const path = mediaPathOf("event-cover", id);
    await putObject(path, Uint8Array.from([1, 2, 3]), "image/webp", {
      uploadedBy: "u-teacher",
      kind: "event-cover",
      committed: "false",
      width: "1280",
      height: "720",
    });

    const claimed = await claimUploadedMedia({
      kind: "event-cover",
      mediaId: id,
      actor: { uid: "u-teacher" },
    });
    expect(claimed).toEqual({ path, width: 1280, height: 720 });
    expect((await objectMeta(path))?.metadata.committed).toBe("true");

    // Reusing an already-committed mediaId on another record must fail even for staff.
    await expect(
      claimUploadedMedia({
        kind: "event-cover",
        mediaId: id,
        actor: { uid: "admin-1" },
        canOverrideOwner: true,
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "validation");
  });

  it("rejects foreign uploads unless caller has override permission", async () => {
    const id = "foreignimg1234567890ab";
    const path = mediaPathOf("project-cover", id);
    await putObject(path, Uint8Array.from([1, 2, 3]), "image/webp", {
      uploadedBy: "student-a",
      kind: "project-cover",
      committed: "false",
    });

    await expect(
      claimUploadedMedia({
        kind: "project-cover",
        mediaId: id,
        actor: { uid: "student-b" },
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "forbidden");

    const overridden = await claimUploadedMedia({
      kind: "project-cover",
      mediaId: id,
      actor: { uid: "admin-1" },
      canOverrideOwner: true,
    });
    expect(overridden.path).toBe(path);
  });

  it("rejects missing or wrong-kind uploads", async () => {
    await expect(
      claimUploadedMedia({
        kind: "event-cover",
        mediaId: "doesnotexist1234567890",
        actor: { uid: "u-1" },
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "validation");

    const id = "wrongkind1234567890abc";
    await putObject(mediaPathOf("news-cover", id), Uint8Array.from([1]), "image/webp", {
      uploadedBy: "u-1",
      kind: "event-cover",
      committed: "false",
    });
    await expect(
      claimUploadedMedia({ kind: "news-cover", mediaId: id, actor: { uid: "u-1" } }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "validation");
  });

  it("rolls back committed flag on DB failure so upload is cleanable and retry succeeds", async () => {
    const oldId = "oldcover_rollback12345";
    const newId = "newcover_rollback12345";
    const oldPath = mediaPathOf("news-cover", oldId);
    const newPath = mediaPathOf("news-cover", newId);
    await putObject(oldPath, Uint8Array.from([1]), "image/webp", {
      uploadedBy: "u-admin",
      kind: "news-cover",
      committed: "true",
    });
    await putObject(newPath, Uint8Array.from([2]), "image/webp", {
      uploadedBy: "u-admin",
      kind: "news-cover",
      committed: "false",
    });

    // Simulate a failing Firestore write: claim must roll back and old cover must stay intact.
    await expect(
      withCoverUpdate(
        {
          kind: "news-cover",
          mediaId: newId,
          previousPath: oldPath,
          actor: { uid: "u-admin" },
        },
        async () => {
          expect((await objectMeta(newPath))?.metadata.committed).toBe("true");
          throw new Error("firestore-unavailable");
        },
      ),
    ).rejects.toThrow("firestore-unavailable");

    expect((await objectMeta(newPath))?.metadata.committed).toBe("false");
    expect(await readObject(oldPath)).not.toBeNull();

    // User retries Save with the exact same mediaId -> succeeds and drops the replaced cover.
    const retried = await withCoverUpdate(
      {
        kind: "news-cover",
        mediaId: newId,
        previousPath: oldPath,
        actor: { uid: "u-admin" },
      },
      async ({ coverPath }) => {
        expect(coverPath).toBe(newPath);
        return "saved";
      },
    );
    expect(retried).toEqual({ coverPath: newPath, change: "changed", result: "saved" });
    expect((await objectMeta(newPath))?.metadata.committed).toBe("true");
    expect(await readObject(oldPath)).toBeNull();
    expect(await readObject(newPath)).not.toBeNull();
  });

  it("rolls back withUploadedMedia when gallery write fails and allows only one concurrent claim", async () => {
    const id = "gallery_rollback_12345";
    const path = mediaPathOf("gallery-photo", id);
    await putObject(path, Uint8Array.from([9]), "image/webp", {
      uploadedBy: "u-admin",
      kind: "gallery-photo",
      committed: "false",
      width: "800",
      height: "600",
    });

    await expect(
      withUploadedMedia(
        { kind: "gallery-photo", mediaId: id, actor: { uid: "u-admin" } },
        async () => {
          throw new Error("batch-failed");
        },
      ),
    ).rejects.toThrow("batch-failed");
    expect((await objectMeta(path))?.metadata.committed).toBe("false");

    // Two parallel claims on the same mediaId: exactly one succeeds, one fails with validation.
    const results = await Promise.allSettled([
      claimUploadedMedia({ kind: "gallery-photo", mediaId: id, actor: { uid: "u-admin" } }),
      claimUploadedMedia({ kind: "gallery-photo", mediaId: id, actor: { uid: "u-admin" } }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it("handles cover removal and unchanged fixture covers safely", async () => {
    const coverId = "remove_cover_123456789";
    const coverPath = mediaPathOf("news-cover", coverId);
    await putObject(coverPath, Uint8Array.from([3]), "image/webp", {
      uploadedBy: "u-admin",
      kind: "news-cover",
      committed: "true",
    });

    const removed = await withCoverUpdate(
      {
        kind: "news-cover",
        mediaId: null,
        previousPath: coverPath,
        actor: { uid: "u-admin" },
      },
      async ({ coverPath: next }) => {
        expect(next).toBeNull();
        // Old file stays intact until the DB write finishes.
        expect(await readObject(coverPath)).not.toBeNull();
        return "removed";
      },
    );
    expect(removed).toEqual({ coverPath: null, change: "removed", result: "removed" });
    expect(await readObject(coverPath)).toBeNull();

    const kept = await withCoverUpdate(
      {
        kind: "news-cover",
        mediaId: undefined,
        previousPath: "https://picsum.photos/seed/keep/800/400",
        actor: { uid: "u-admin" },
      },
      async () => "kept",
    );
    expect(kept).toEqual({
      coverPath: "https://picsum.photos/seed/keep/800/400",
      change: "unchanged",
      result: "kept",
    });
    // Legacy external URLs are ignored by dropMediaObject.
    await expect(
      dropMediaObject("https://picsum.photos/seed/keep/800/400"),
    ).resolves.toBeUndefined();
  });
});
