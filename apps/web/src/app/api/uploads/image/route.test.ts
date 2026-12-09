// @vitest-environment node
import { NextRequest } from "next/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MEDIA_INTAKE_MAX_BYTES, MEDIA_MAX_BYTES, type User } from "@eee/schemas";

const state: { user: User | null } = { user: null };

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
  env: {
    DATA_SOURCE: "memory",
    UPSTASH_REDIS_REST_URL: undefined,
    UPSTASH_REDIS_REST_TOKEN: undefined,
  },
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => state.user,
}));

import { mediaPathOf, objectMeta } from "@/lib/storage";
import { POST } from "./route";

function fakeUser(role: User["role"], status: User["status"] = "active", uid = `u-${role}`): User {
  const now = new Date().toISOString();
  return {
    uid,
    tenantId: "eee",
    email: `${role}@university.edu`,
    emailVerified: true,
    displayName: `${role} user`,
    photoURL: null,
    role,
    status,
    personId: null,
    providers: ["password"],
    requestedRole: null,
    requestedStudentId: null,
    requestedBatch: null,
    requestedGraduationYear: null,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: now,
    approvedAt: now,
    approvedBy: null,
    createdAt: now,
    updatedAt: now,
  };
}

async function samplePngFile() {
  const buf = await sharp({
    create: { width: 320, height: 180, channels: 3, background: { r: 26, g: 86, b: 219 } },
  })
    .png()
    .toBuffer();
  return new File([new Uint8Array(buf)], "cover.png", { type: "image/png" });
}

function makeUploadReq(
  query: string,
  file?: File,
  extraHeaders?: Record<string, string>,
  opts: { omitOrigin?: boolean } = {},
) {
  const form = new FormData();
  if (file) form.set("file", file);
  const headers: Record<string, string> = opts.omitOrigin
    ? { ...extraHeaders }
    : { origin: "http://localhost:3000", ...extraHeaders };
  return new NextRequest(`http://localhost:3000/api/uploads/image${query}`, {
    method: "POST",
    body: form,
    headers,
  });
}

describe("POST /api/uploads/image", () => {
  beforeEach(() => {
    state.user = null;
  });

  it("rejects missing Origin, cross-site origin, and cross-site sec-fetch-site with 403", async () => {
    state.user = fakeUser("admin");
    const missingOrigin = await POST(
      makeUploadReq("?kind=event-cover", await samplePngFile(), undefined, { omitOrigin: true }),
    );
    expect(missingOrigin.status).toBe(403);

    const badOrigin = await POST(
      makeUploadReq("?kind=event-cover", await samplePngFile(), {
        origin: "https://evil.example",
      }),
    );
    expect(badOrigin.status).toBe(403);

    const crossSite = await POST(
      makeUploadReq(
        "?kind=event-cover",
        await samplePngFile(),
        { "sec-fetch-site": "cross-site" },
        { omitOrigin: true },
      ),
    );
    expect(crossSite.status).toBe(403);
  });

  it("returns 401 when anonymous (even without Origin header)", async () => {
    const res = await POST(
      makeUploadReq("?kind=event-cover", await samplePngFile(), undefined, { omitOrigin: true }),
    );
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("unauthenticated");
  });

  it("returns 403 for pending users", async () => {
    state.user = fakeUser("pending", "pending");
    const res = await POST(makeUploadReq("?kind=project-cover", await samplePngFile()));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("pending-approval");
  });

  it("enforces per-kind RBAC permissions", async () => {
    state.user = fakeUser("student");
    const res = await POST(makeUploadReq("?kind=event-cover", await samplePngFile()));
    expect(res.status).toBe(403);

    state.user = fakeUser("alumni");
    const res2 = await POST(makeUploadReq("?kind=project-cover", await samplePngFile()));
    expect(res2.status).toBe(403);
  });

  it("rejects invalid or extra query parameters strictly", async () => {
    state.user = fakeUser("admin");
    const res = await POST(makeUploadReq("?kind=event-cover&extra=1", await samplePngFile()));
    expect(res.status).toBe(422);
  });

  it("returns 413 when content-length exceeds intake ceiling", async () => {
    state.user = fakeUser("admin");
    const req = new NextRequest("http://localhost:3000/api/uploads/image?kind=event-cover", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "multipart/form-data; boundary=test",
        "content-length": String(MEDIA_INTAKE_MAX_BYTES + 128 * 1024),
      },
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
    const json = await res.json();
    expect(json.error.code).toBe("too-large");
  });

  it("aborts chunked streams that exceed intake ceiling without a Content-Length header", async () => {
    state.user = fakeUser("admin", "active", "u-chunk-test");
    const chunk = new Uint8Array(1024 * 1024); // 1 MiB per chunk
    let emitted = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (emitted >= 20) {
          controller.close();
          return;
        }
        emitted++;
        controller.enqueue(chunk);
      },
    });
    const req = new NextRequest("http://localhost:3000/api/uploads/image?kind=event-cover", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "multipart/form-data; boundary=test",
      },
      body: stream,
      duplex: "half",
    });
    const res = await POST(req);
    expect(res.status).toBe(413);
    // Stream aborted once past 15 MiB + 64 KiB, before reading all 20 chunks.
    expect(emitted).toBeLessThan(20);
  });

  it("compresses, stores uncommitted metadata, and returns a 128-bit opaque mediaId", async () => {
    state.user = fakeUser("teacher", "active", "u-teacher-ok");
    const res = await POST(makeUploadReq("?kind=event-cover", await samplePngFile()));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.mediaId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(json.data.previewUrl).toBe(`/api/media/event-cover/${json.data.mediaId}`);
    expect(json.data.bytes).toBeLessThanOrEqual(MEDIA_MAX_BYTES);
    expect(json.data.width).toBe(320);
    expect(json.data.height).toBe(180);
    // Storage path must never be present in the response payload.
    expect("path" in json.data).toBe(false);
    expect(JSON.stringify(json)).not.toContain(".webp");

    const stored = await objectMeta(mediaPathOf("event-cover", json.data.mediaId));
    expect(stored?.contentType).toBe("image/webp");
    expect(stored?.metadata.committed).toBe("false");
    expect(stored?.metadata.uploadedBy).toBe("u-teacher-ok");
    expect(stored?.metadata.kind).toBe("event-cover");
  });

  it("lets students upload person-photo for their portal profile", async () => {
    state.user = fakeUser("student", "active", "u-student-photo");
    const res = await POST(makeUploadReq("?kind=person-photo", await samplePngFile()));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.previewUrl).toBe(`/api/media/person-photo/${json.data.mediaId}`);
    expect(json.data.bytes).toBeLessThanOrEqual(1024 * 1024);
    const stored = await objectMeta(mediaPathOf("person-photo", json.data.mediaId));
    expect(stored?.metadata.kind).toBe("person-photo");
    expect(stored?.metadata.uploadedBy).toBe("u-student-photo");
  });

  it("rate limits cover uploads at 20/10m and gallery batches at 60/10m", async () => {
    state.user = fakeUser("student", "active", "u-cover-burst");
    const file = await samplePngFile();
    let coverStatus = 200;
    for (let i = 0; i < 21; i++) {
      const res = await POST(makeUploadReq("?kind=project-cover", file));
      coverStatus = res.status;
      if (coverStatus === 429) break;
    }
    expect(coverStatus).toBe(429);

    state.user = fakeUser("admin", "active", "u-gallery-burst");
    let galleryStatus = 200;
    for (let i = 0; i < 61; i++) {
      const res = await POST(makeUploadReq("?kind=gallery-photo", file));
      galleryStatus = res.status;
      if (galleryStatus === 429) break;
    }
    expect(galleryStatus).toBe(429);
  }, 30_000);
});
