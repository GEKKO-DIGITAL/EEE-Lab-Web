import { describe, expect, it, vi } from "vitest";

import { AppError } from "@/lib/errors/app-error";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: { DATA_SOURCE: "memory" } }));

import { mediaPathOf, objectMeta, putObject, readObject } from "@/lib/storage";
import { claimUploadedMedia, dropMediaObject, resolveCoverUpdate } from "./commit";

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

  it("defers deletion of replaced or removed covers until dropMediaObject is called post-write", async () => {
    const oldId = "oldcover1234567890abcd";
    const newId = "newcover1234567890abcd";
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

    const replaced = await resolveCoverUpdate({
      kind: "news-cover",
      mediaId: newId,
      previousPath: oldPath,
      actor: { uid: "u-admin" },
    });
    expect(replaced).toEqual({
      coverPath: newPath,
      change: "changed",
      previousToDelete: oldPath,
    });
    // Old file stays intact until the DB write succeeds and dropMediaObject runs.
    expect(await readObject(oldPath)).not.toBeNull();
    await dropMediaObject(replaced.previousToDelete);
    expect(await readObject(oldPath)).toBeNull();
    expect(await readObject(newPath)).not.toBeNull();

    const removed = await resolveCoverUpdate({
      kind: "news-cover",
      mediaId: null,
      previousPath: newPath,
      actor: { uid: "u-admin" },
    });
    expect(removed).toEqual({
      coverPath: null,
      change: "removed",
      previousToDelete: newPath,
    });
    expect(await readObject(newPath)).not.toBeNull();
    await dropMediaObject(removed.previousToDelete);
    expect(await readObject(newPath)).toBeNull();

    const kept = await resolveCoverUpdate({
      kind: "news-cover",
      mediaId: undefined,
      previousPath: "https://picsum.photos/seed/keep/800/400",
      actor: { uid: "u-admin" },
    });
    expect(kept).toEqual({
      coverPath: "https://picsum.photos/seed/keep/800/400",
      change: "unchanged",
      previousToDelete: null,
    });
  });
});
