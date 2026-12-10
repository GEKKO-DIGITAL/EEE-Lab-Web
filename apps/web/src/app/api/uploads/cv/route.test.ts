// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "@eee/schemas";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
  env: {
    DATA_SOURCE: "memory",
    AUTH_MODE: "demo",
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  },
}));

const sessionState: { user: User | null } = { user: null };
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => sessionState.user),
}));
vi.mock("@/lib/security/rate-limit", () => ({
  enforceRateLimit: vi.fn(async () => null),
}));

import { POST } from "@/app/api/uploads/cv/route";
import { cvPathOf, enrichMediaMeta, objectMeta } from "@/lib/storage";

const ACTIVE_USER: User = {
  uid: "teacher-1",
  tenantId: "eee",
  email: "teacher@iiuc.ac.bd",
  emailVerified: true,
  displayName: "Dr. Test",
  photoURL: null,
  role: "teacher",
  status: "active",
  personId: "p-1",
  providers: ["password"],
  requestedRole: null,
  requestedStudentId: null,
  requestedBatch: null,
  requestedGraduationYear: null,
  note: null,
  proof: null,
  sessionVersion: 0,
  lastLoginAt: null,
  approvedAt: "2026-01-01T00:00:00.000Z",
  approvedBy: "admin",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function makeUploadReq(file: File): NextRequest {
  const form = new FormData();
  form.append("file", file);
  return new NextRequest("http://localhost:3000/api/uploads/cv", {
    method: "POST",
    headers: { origin: "http://localhost:3000" },
    body: form,
  });
}

describe("POST /api/uploads/cv", () => {
  beforeEach(() => {
    sessionState.user = ACTIVE_USER;
  });

  it("rejects non-PDF files even with a .pdf filename", async () => {
    const fake = new File(["<html>not a pdf</html>"], "fake.pdf", { type: "application/pdf" });
    const res = await POST(makeUploadReq(fake));
    expect(res.status).toBe(422);
    const json = (await res.json()) as { ok: boolean };
    expect(json.ok).toBe(false);
  });

  it("stores valid PDF bytes uncommitted and returns an opaque cvId", async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);
    const pdf = new File([pdfBytes], "Dr Zahid CV.pdf", { type: "application/pdf" });
    const res = await POST(makeUploadReq(pdf));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: true;
      data: { cvId: string; previewUrl: string; bytes: number; fileName: string };
    };
    expect(json.ok).toBe(true);
    expect(json.data.cvId.length).toBeGreaterThanOrEqual(10);
    expect(json.data.previewUrl).toBe(`/api/media/person-cv/${json.data.cvId}`);
    expect(json.data.fileName).toBe("Dr Zahid CV.pdf");

    const meta = await objectMeta(cvPathOf(json.data.cvId));
    expect(meta?.contentType).toBe("application/pdf");
    expect(meta?.metadata.committed).toBe("false");
    expect(meta?.metadata.kind).toBe("person-cv");
  });

  it("enriches CV storage paths when Supabase omits custom upload metadata", () => {
    const path = cvPathOf("abcdefghij123456");
    expect(enrichMediaMeta(path, {})).toEqual({
      kind: "person-cv",
      committed: "false",
    });
    expect(enrichMediaMeta(path, { committed: "true" })).toEqual({
      kind: "person-cv",
      committed: "true",
    });
  });
});
