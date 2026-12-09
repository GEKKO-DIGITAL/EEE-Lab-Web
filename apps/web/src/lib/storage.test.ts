// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: { DATA_SOURCE: "memory" } }));

import {
  mediaPathOf,
  putObject,
  putProof,
  readObject,
  readProof,
  resolveBucketKey,
} from "./storage";

describe("resolveBucketKey", () => {
  it("maps media and proof logical paths to Supabase buckets", () => {
    expect(resolveBucketKey("media/event-cover/abc123def456.webp")).toEqual({
      bucket: "media",
      key: "event-cover/abc123def456.webp",
    });
    expect(resolveBucketKey("registration-proofs/uid/file.webp")).toEqual({
      bucket: "proofs",
      key: "registration-proofs/uid/file.webp",
    });
  });
});

describe("demo/memory storage eviction safety", () => {
  beforeEach(() => {
    globalThis.__eeeObjects = undefined;
  });

  it("only evicts uncommitted media/ objects and never evicts saved covers or pending ID proofs", async () => {
    const savedCover = mediaPathOf("event-cover", "savedcover_1234567890a");
    const pendingProof = "registration-proofs/pending-0/id-card.webp";
    await putObject(savedCover, Uint8Array.from([1, 2, 3]), "image/webp", {
      committed: "true",
      kind: "event-cover",
      uploadedBy: "u-admin",
    });
    await putProof(pendingProof, Uint8Array.from([4, 5, 6]), "image/webp");

    // Flood the in-memory store past MAX_MEMORY_OBJECTS (100) with uncommitted uploads.
    const firstUncommitted = mediaPathOf("news-cover", "uncommitted_0000000000");
    await putObject(firstUncommitted, Uint8Array.from([7]), "image/webp", {
      committed: "false",
      kind: "news-cover",
      uploadedBy: "u-admin",
    });
    for (let i = 1; i <= 110; i++) {
      const id = `uncommitted_${String(i).padStart(10, "0")}`;
      await putObject(mediaPathOf("news-cover", id), Uint8Array.from([i % 255]), "image/webp", {
        committed: "false",
        kind: "news-cover",
        uploadedBy: "u-admin",
      });
    }

    // Old uncommitted media was evicted, while committed cover and pending ID proof remain intact.
    expect(await readObject(firstUncommitted)).toBeNull();
    expect(await readObject(savedCover)).not.toBeNull();
    expect(await readProof(pendingProof)).not.toBeNull();
  });
});
