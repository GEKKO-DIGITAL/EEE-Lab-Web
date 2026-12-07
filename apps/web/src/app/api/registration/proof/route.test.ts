// @vitest-environment node
import { NextRequest } from "next/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MEDIA_MAX_BYTES, type User } from "@eee/schemas";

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

import { getUserByUid, upsertUser } from "@/features/auth/users.repo";
import { readProof } from "@/lib/storage";
import { POST } from "./route";

function mkUser(overrides: Partial<User> = {}): User {
  const now = new Date().toISOString();
  return {
    uid: "pending-proof-1",
    tenantId: "eee",
    email: "applicant@university.edu",
    emailVerified: true,
    displayName: "Applicant One",
    photoURL: null,
    role: "pending",
    status: "pending",
    personId: null,
    providers: ["password"],
    requestedRole: "student",
    requestedStudentId: "C221022",
    requestedBatch: "2022",
    requestedGraduationYear: 2026,
    note: null,
    proof: null,
    sessionVersion: 0,
    lastLoginAt: now,
    approvedAt: null,
    approvedBy: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeReq(
  file?: File,
  headers: Record<string, string> = { origin: "http://localhost:3000" },
) {
  const form = new FormData();
  if (file) form.set("file", file);
  return new NextRequest("http://localhost:3000/api/registration/proof", {
    method: "POST",
    body: form,
    headers,
  });
}

describe("POST /api/registration/proof", () => {
  beforeEach(() => {
    state.user = null;
    globalThis.__eeeMemoryDb = undefined;
    globalThis.__eeeMemorySeeded = undefined;
    globalThis.__eeeObjects = undefined;
  });

  it("returns 401 when anonymous and 403 on missing Origin or non-pending status", async () => {
    const anon = await POST(makeReq(undefined, {}));
    expect(anon.status).toBe(401);

    const active = mkUser({ uid: "active-1", role: "student", status: "active" });
    state.user = active;
    expect((await POST(makeReq(undefined, {}))).status).toBe(403);
    expect((await POST(makeReq())).status).toBe(403);
  });

  it("compresses an image proof to <= 2 MiB WebP and attaches it to the pending user", async () => {
    const applicant = mkUser({ uid: "pending-img-1" });
    await upsertUser(applicant);
    state.user = applicant;

    const png = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 10, g: 80, b: 140 } },
    })
      .png()
      .toBuffer();
    const file = new File([new Uint8Array(png)], "student-id.png", { type: "image/png" });

    const res = await POST(makeReq(file));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.name).toBe("student-id.webp");

    const updated = await getUserByUid(applicant.uid);
    expect(updated?.proof?.contentType).toBe("image/webp");
    expect(updated?.proof?.size).toBeLessThanOrEqual(MEDIA_MAX_BYTES);
    expect(await readProof(updated!.proof!.path)).not.toBeNull();
  });

  it("accepts a PDF <= 2 MiB and rejects PDFs over 2 MiB or unsupported types", async () => {
    const applicant = mkUser({ uid: "pending-pdf-1" });
    await upsertUser(applicant);
    state.user = applicant;

    const smallPdf = new File([new TextEncoder().encode("%PDF-1.7\nhello")], "id.pdf", {
      type: "application/pdf",
    });
    const okRes = await POST(makeReq(smallPdf));
    expect(okRes.status).toBe(200);

    const bigBuf = new Uint8Array(MEDIA_MAX_BYTES + 1024);
    bigBuf.set(new TextEncoder().encode("%PDF-1.7\n"));
    const bigRes = await POST(makeReq(new File([bigBuf], "huge.pdf", { type: "application/pdf" })));
    expect(bigRes.status).toBe(413);

    const badRes = await POST(
      makeReq(new File([new TextEncoder().encode("<svg/>")], "bad.svg", { type: "image/svg+xml" })),
    );
    expect(badRes.status).toBe(422);
  });
});
