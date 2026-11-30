// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "@eee/schemas";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: { DATA_SOURCE: "memory", AUTH_MODE: "demo" } }));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

const sessionState: { user: User | null } = { user: null };

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: vi.fn(async () => sessionState.user),
}));

vi.mock("@/lib/auth/guards", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    requestMeta: vi.fn(async () => ({})),
  };
});

import { saveEventAction } from "@/features/events/actions";
import { saveNewsAction } from "@/features/news/actions";
import { mediaPathOf, objectMeta, putObject } from "@/lib/storage";

function mkUser(uid: string, role: User["role"]): User {
  const now = new Date().toISOString();
  return {
    uid,
    tenantId: "eee",
    email: `${uid}@example.com`,
    emailVerified: true,
    displayName: uid,
    photoURL: null,
    role,
    status: "active",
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

describe("cover media ownership in Server Actions", () => {
  beforeEach(() => {
    globalThis.__eeeMemoryDb = undefined;
    globalThis.__eeeMemorySeeded = undefined;
    globalThis.__eeeObjects = undefined;
    sessionState.user = null;
  });

  it("blocks a teacher from attaching another user's uploaded event cover and preserves uncommitted state", async () => {
    const mediaId = "event_foreign_12345678";
    const path = mediaPathOf("event-cover", mediaId);
    await putObject(path, Uint8Array.from([1, 2, 3]), "image/webp", {
      uploadedBy: "u-teacher-a",
      kind: "event-cover",
      committed: "false",
      width: "1200",
      height: "675",
    });

    sessionState.user = mkUser("u-teacher-b", "teacher");
    const res = await saveEventAction({
      id: null,
      status: "draft",
      data: {
        title: "Power Systems Colloquium",
        type: "seminar",
        summary: "Guest seminar",
        description: "Detailed agenda",
        startAt: "2027-03-10T10:00:00.000Z",
        endAt: null,
        location: "Room 301",
        isOnline: false,
        audience: "public",
        registrationOpen: false,
        registrationDeadline: null,
        capacity: null,
        organizerIds: [],
        featured: false,
        coverMediaId: mediaId,
      },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("forbidden");
    // Upload remains uncommitted for its real owner.
    expect((await objectMeta(path))?.metadata.committed).toBe("false");
  });

  it("blocks a teacher from attaching another user's news cover while allowing a publisher to commit", async () => {
    const mediaId = "news_foreign_123456789";
    const path = mediaPathOf("news-cover", mediaId);
    await putObject(path, Uint8Array.from([4, 5, 6]), "image/webp", {
      uploadedBy: "u-teacher-a",
      kind: "news-cover",
      committed: "false",
      width: "1200",
      height: "675",
    });

    sessionState.user = mkUser("u-teacher-b", "teacher");
    const denied = await saveNewsAction({
      id: null,
      status: "draft",
      data: {
        title: "Lab equipment arrival",
        excerpt: "New oscilloscopes installed",
        body: "The department has commissioned four new oscilloscopes.",
        kind: "news",
        audience: "public",
        pinned: false,
        coverMediaId: mediaId,
      },
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error.code).toBe("forbidden");
    expect((await objectMeta(path))?.metadata.committed).toBe("false");

    // Admin with news:publish override succeeds and marks the upload committed.
    sessionState.user = mkUser("u-admin", "admin");
    const allowed = await saveNewsAction({
      id: null,
      status: "published",
      data: {
        title: "Lab equipment arrival",
        excerpt: "New oscilloscopes installed",
        body: "The department has commissioned four new oscilloscopes.",
        kind: "news",
        audience: "public",
        pinned: false,
        coverMediaId: mediaId,
      },
    });
    expect(allowed.ok).toBe(true);
    expect((await objectMeta(path))?.metadata.committed).toBe("true");
  });
});
