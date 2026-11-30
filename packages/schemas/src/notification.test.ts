import { describe, expect, it } from "vitest";

import {
  audienceToRoleRooms,
  batchRoom,
  broadcastNotificationSchema,
  COLLECTIONS,
  eventRoom,
  isBroadcastRead,
  isNotificationRole,
  NOTIFICATION_RETENTION_DAYS,
  notificationDtoSchema,
  notificationExpiresAt,
  notificationListQuerySchema,
  notificationMarkReadInput,
  notificationSyncInput,
  roleRoom,
  toBroadcastNotificationDto,
  toDirectNotificationDto,
  userNotificationSchema,
  userRoom,
} from "./index";

describe("notification collections, roles & room builders", () => {
  it("registers the three notification collections", () => {
    expect(COLLECTIONS.userNotifications).toBe("userNotifications");
    expect(COLLECTIONS.broadcastNotifications).toBe("broadcastNotifications");
    expect(COLLECTIONS.notificationState).toBe("notificationState");
  });

  it("restricts notification roles strictly to student, alumni, and teacher", () => {
    expect(isNotificationRole("student")).toBe(true);
    expect(isNotificationRole("alumni")).toBe(true);
    expect(isNotificationRole("teacher")).toBe(true);

    expect(isNotificationRole("pending")).toBe(false);
    expect(isNotificationRole("admin")).toBe(false);
    expect(isNotificationRole("superadmin")).toBe(false);
    expect(isNotificationRole("masteradmin")).toBe(false);
    expect(isNotificationRole(null)).toBe(false);
    expect(isNotificationRole(undefined)).toBe(false);
    expect(isNotificationRole("")).toBe(false);
  });

  it("maps news/event audience to exact role rooms without leaking across student/alumni", () => {
    expect(audienceToRoleRooms("students")).toEqual(["role:student", "role:teacher"]);
    expect(audienceToRoleRooms("alumni")).toEqual(["role:alumni", "role:teacher"]);
    expect(audienceToRoleRooms("public")).toEqual(["role:student", "role:alumni", "role:teacher"]);
    expect(audienceToRoleRooms("members")).toEqual(["role:student", "role:alumni", "role:teacher"]);
  });

  it("normalises batch rooms and rejects empty or oversized inputs", () => {
    expect(userRoom("u123")).toBe("user:u123");
    expect(roleRoom("student")).toBe("role:student");
    expect(eventRoom("ev_42")).toBe("event:ev_42");
    expect(batchRoom("54th")).toBe("batch:54th");
    expect(batchRoom("  EEE 2022!  ")).toBe("batch:eee-2022");
    expect(batchRoom("")).toBeNull();
    expect(batchRoom("   ")).toBeNull();
    expect(batchRoom("!!!")).toBeNull();
    expect(batchRoom(null)).toBeNull();
    expect(batchRoom("a".repeat(41))).toBeNull();
  });
});

describe("notification input validation & security invariants", () => {
  it("strictly validates sync and mark-read inputs and rejects extra/malformed keys", () => {
    expect(notificationSyncInput.safeParse({ since: "2026-11-30T10:00:00.000Z" }).success).toBe(
      true,
    );
    expect(notificationSyncInput.safeParse({ since: "not-a-date" }).success).toBe(false);
    expect(
      notificationSyncInput.safeParse({ since: "2026-11-30T10:00:00.000Z", uid: "spoof" }).success,
    ).toBe(false);

    expect(
      notificationMarkReadInput.safeParse({ id: "notif_123456", scope: "direct" }).success,
    ).toBe(true);
    expect(
      notificationMarkReadInput.safeParse({ id: "notif_123456", scope: "broadcast" }).success,
    ).toBe(true);
    expect(notificationMarkReadInput.safeParse({ id: "x", scope: "direct" }).success).toBe(false);
    expect(
      notificationMarkReadInput.safeParse({
        id: "notif_123456",
        scope: "direct",
        recipientUid: "other",
      }).success,
    ).toBe(false);
  });

  it("rejects open-redirect and external hrefs in notification docs", () => {
    const base = {
      id: "notif_123456",
      tenantId: "eee",
      recipientUid: "uid-1",
      type: "project.reviewed" as const,
      category: "project" as const,
      title: "Project approved",
      body: "Your project was approved.",
      actorName: "Dr. Rahman",
      dedupeKey: "project:review:p1",
      read: false,
      readAt: null,
      createdAt: "2026-11-30T10:00:00.000Z",
      expiresAt: "2027-02-28T10:00:00.000Z",
    };

    expect(userNotificationSchema.safeParse({ ...base, href: "/portal/projects/p1" }).success).toBe(
      true,
    );
    expect(userNotificationSchema.safeParse({ ...base, href: "https://evil.com" }).success).toBe(
      false,
    );
    expect(userNotificationSchema.safeParse({ ...base, href: "//evil.com/phish" }).success).toBe(
      false,
    );
    expect(userNotificationSchema.safeParse({ ...base, href: "/portal\\evil" }).success).toBe(
      false,
    );
  });

  it("clamps list query limits and validates optional category", () => {
    expect(notificationListQuerySchema.parse({}).limit).toBe(20);
    expect(notificationListQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(notificationListQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(notificationListQuerySchema.safeParse({ category: "news" }).success).toBe(true);
    expect(notificationListQuerySchema.safeParse({ category: "invalid" }).success).toBe(false);
  });
});

describe("DTO sanitization, broadcast read watermark & retention", () => {
  it("strips recipientUid, dedupeKey, tenantId, and excludeUid from wire DTOs", () => {
    const direct = userNotificationSchema.parse({
      id: "dir_12345678",
      recipientUid: "secret-uid-1",
      type: "project.reviewed",
      category: "project",
      title: "Project approved",
      body: "Your project has been published.",
      href: "/portal/projects/p1",
      actorName: "Dr. Rahman",
      dedupeKey: "project:review:p1",
      createdAt: "2026-11-30T10:00:00.000Z",
      expiresAt: "2027-02-28T10:00:00.000Z",
    });
    const directDto = toDirectNotificationDto(direct);
    expect(notificationDtoSchema.safeParse(directDto).success).toBe(true);
    expect("recipientUid" in directDto).toBe(false);
    expect("dedupeKey" in directDto).toBe(false);
    expect("tenantId" in directDto).toBe(false);

    const broadcast = broadcastNotificationSchema.parse({
      id: "brd_12345678",
      targetRooms: ["role:student", "role:teacher"],
      excludeUid: "author-uid-99",
      type: "news.published",
      category: "news",
      title: "Lab Notice",
      body: "Spring lab schedule is live.",
      href: "/portal/news/lab-notice",
      actorName: "EEE Office",
      dedupeKey: "news:publish:n1",
      createdAt: "2026-11-30T10:00:00.000Z",
      expiresAt: "2027-02-28T10:00:00.000Z",
    });
    const brdDto = toBroadcastNotificationDto(broadcast, null);
    expect(notificationDtoSchema.safeParse(brdDto).success).toBe(true);
    expect("excludeUid" in brdDto).toBe(false);
    expect("targetRooms" in brdDto).toBe(false);
    expect("dedupeKey" in brdDto).toBe(false);
    expect(brdDto.read).toBe(false);
  });

  it("evaluates broadcast read watermark and individual read IDs accurately", () => {
    const doc = { id: "brd_001", createdAt: "2026-11-30T10:00:00.000Z" };
    expect(isBroadcastRead(doc, null)).toBe(false);
    expect(
      isBroadcastRead(doc, {
        broadcastReadBefore: "2026-11-30T09:59:59.999Z",
        readBroadcastIds: [],
      }),
    ).toBe(false);
    expect(
      isBroadcastRead(doc, {
        broadcastReadBefore: "2026-11-30T10:00:00.000Z",
        readBroadcastIds: [],
      }),
    ).toBe(true);
    expect(
      isBroadcastRead(doc, {
        broadcastReadBefore: "2026-11-30T09:00:00.000Z",
        readBroadcastIds: ["brd_001"],
      }),
    ).toBe(true);
  });

  it("computes 90-day retention expiry deterministically", () => {
    const start = "2026-01-01T00:00:00.000Z";
    const exp = notificationExpiresAt(start);
    const diffDays = (Date.parse(exp) - Date.parse(start)) / 86_400_000;
    expect(diffDays).toBe(NOTIFICATION_RETENTION_DAYS);
  });
});
