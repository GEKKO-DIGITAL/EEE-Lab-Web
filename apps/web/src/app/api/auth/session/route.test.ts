// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionUser } from "@eee/schemas";

vi.mock("server-only", () => ({}));

const state: { viewer: SessionUser | null; photo: string | null } = { viewer: null, photo: null };
const viewerPhotoUrl = vi.fn(async (_personId: string | null | undefined) => state.photo);
vi.mock("@/lib/auth/session", () => ({ getViewer: vi.fn(async () => state.viewer) }));
vi.mock("@/features/people/viewer-photo", () => ({
  viewerPhotoUrl: (id: string | null | undefined) => viewerPhotoUrl(id),
}));
vi.mock("@/features/auth/service", () => ({ signInWithIdToken: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/security/app-check", () => ({ APP_CHECK_HEADER: "x", verifyAppCheck: vi.fn() }));
vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => null) }));
vi.mock("@/lib/security/ip-blocklist", () => ({ enforceIpBlocklist: vi.fn(async () => null) }));

import { GET } from "@/app/api/auth/session/route";

const VIEWER: SessionUser = {
  uid: "u1",
  email: "member@iiuc.ac.bd",
  displayName: "Member",
  photoURL: null,
  role: "student",
  status: "active",
  personId: "p1",
};

describe("GET /api/auth/session", () => {
  beforeEach(() => {
    state.viewer = null;
    state.photo = null;
    viewerPhotoUrl.mockClear();
  });

  it("returns null for anonymous visitors without touching the directory", async () => {
    const body = await (await GET()).json();
    expect(body.data).toBeNull();
    expect(viewerPhotoUrl).not.toHaveBeenCalled();
  });

  it("uses the linked profile photo for the header chip", async () => {
    state.viewer = VIEWER;
    state.photo = "https://cdn.example/p1.jpg";
    const body = await (await GET()).json();
    expect(viewerPhotoUrl).toHaveBeenCalledWith("p1");
    expect(body.data.photoURL).toBe("https://cdn.example/p1.jpg");
  });

  it("falls back to the account photo when the profile has none", async () => {
    state.viewer = { ...VIEWER, photoURL: "https://google.example/a.png" };
    const body = await (await GET()).json();
    expect(body.data.photoURL).toBe("https://google.example/a.png");
  });
});
