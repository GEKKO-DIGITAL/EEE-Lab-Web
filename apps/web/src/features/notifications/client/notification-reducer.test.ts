import { describe, expect, it } from "vitest";

import type { NotificationDTO } from "@eee/schemas";

import {
  createInitialNotificationState,
  MAX_IN_MEMORY_ITEMS,
  notificationReducer,
  type NotificationStoreState,
} from "./notification-reducer";

function mkDto(id: string, createdAt: string, read = false): NotificationDTO {
  return {
    id,
    scope: "direct",
    type: "project.reviewed",
    category: "project",
    title: `Title ${id}`,
    body: `Body ${id}`,
    href: `/portal/projects/${id}`,
    actorName: "Dr. Karim",
    read,
    createdAt,
  };
}

describe("notificationReducer (pure, StrictMode-safe client state)", () => {
  it("decrements unreadCount strictly once on read even when invoked twice on same state (StrictMode purity)", () => {
    const initial = createInitialNotificationState({
      items: [
        mkDto("n1", "2026-07-01T10:02:00.000Z", false),
        mkDto("n2", "2026-07-01T10:01:00.000Z", false),
        mkDto("n3", "2026-07-01T10:00:00.000Z", false),
      ],
      unreadCount: 3,
      nextCursor: "cur-1",
      syncedAt: "2026-07-01T10:02:00.000Z",
    });

    // React 19 StrictMode invokes reducers twice with the same prev state; both outputs must be identical.
    const nextA = notificationReducer(initial, { type: "read", id: "n1" });
    const nextB = notificationReducer(initial, { type: "read", id: "n1" });
    expect(nextA).toEqual(nextB);
    expect(nextA.unreadCount).toBe(2);
    expect(nextA.items.find((i) => i.id === "n1")?.read).toBe(true);

    // Reading an already-read item is a pure no-op
    const again = notificationReducer(nextA, { type: "read", id: "n1" });
    expect(again).toBe(nextA);
    expect(again.unreadCount).toBe(2);
  });

  it("decrements and rolls back unreadCount for older unread items loaded only in filtered views (wasUnreadHint)", () => {
    const state = createInitialNotificationState({
      items: [mkDto("n1", "2026-07-01T10:00:00.000Z", false)],
      unreadCount: 25,
      nextCursor: "cur-1",
      syncedAt: "2026-07-01T10:00:00.000Z",
    });

    // Item "older-news-99" is not in top-20 ctx.items, only in NotificationCenter filteredItems
    const afterRead = notificationReducer(state, {
      type: "read",
      id: "older-news-99",
      wasUnreadHint: true,
    });
    expect(afterRead.unreadCount).toBe(24);

    // Without hint (e.g. server echo after already decremented), does not double-decrement
    const afterEcho = notificationReducer(afterRead, { type: "read", id: "older-news-99" });
    expect(afterEcho.unreadCount).toBe(24);

    // Rollback restores +1 cleanly
    const rolledBack = notificationReducer(afterRead, {
      type: "rollbackRead",
      id: "older-news-99",
      decremented: true,
    });
    expect(rolledBack.unreadCount).toBe(25);
  });

  it("preserves concurrent live pushes when rolling back failed markRead or markAllRead", () => {
    const s0 = createInitialNotificationState({
      items: [
        mkDto("n1", "2026-07-01T10:00:00.000Z", false),
        mkDto("n2", "2026-07-01T09:59:00.000Z", false),
      ],
      unreadCount: 2,
      nextCursor: null,
      syncedAt: "2026-07-01T10:00:00.000Z",
    });

    // 1. Optimistic markRead on n1 -> live push n3 arrives -> markRead fails & rolls back
    const s1 = notificationReducer(s0, { type: "read", id: "n1" });
    const s2 = notificationReducer(s1, {
      type: "incoming",
      item: mkDto("n3", "2026-07-01T10:05:00.000Z", false),
      alreadySeen: false,
    });
    const s3 = notificationReducer(s2, { type: "rollbackRead", id: "n1", decremented: true });
    expect(s3.items.map((i) => i.id)).toEqual(["n3", "n1", "n2"]);
    expect(s3.items.find((i) => i.id === "n1")?.read).toBe(false);
    expect(s3.items.find((i) => i.id === "n3")?.read).toBe(false);
    expect(s3.unreadCount).toBe(3);

    // 2. Optimistic markAllRead -> live push n4 arrives -> markAllRead fails & rolls back
    const flippedIds = new Set(s3.items.filter((i) => !i.read).map((i) => i.id));
    const s4 = notificationReducer(s3, { type: "readAll" });
    expect(s4.unreadCount).toBe(0);
    const s5 = notificationReducer(s4, {
      type: "incoming",
      item: mkDto("n4", "2026-07-01T10:06:00.000Z", false),
      alreadySeen: false,
    });
    expect(s5.unreadCount).toBe(1);
    const s6 = notificationReducer(s5, {
      type: "rollbackReadAll",
      flippedIds,
      prevUnread: 3,
      prevBefore: null,
    });
    expect(s6.items.map((i) => i.id)).toEqual(["n4", "n3", "n1", "n2"]);
    expect(s6.items.every((i) => !i.read)).toBe(true);
    expect(s6.unreadCount).toBe(4);
  });

  it("readAll(before) leaves newer T2 > before items unread and sets unreadCount to remaining newer unread", () => {
    const s0: NotificationStoreState = {
      items: [
        mkDto("n-new", "2026-07-01T10:05:00.000Z", false),
        mkDto("n-old", "2026-07-01T10:00:00.000Z", false),
      ],
      unreadCount: 2,
      nextCursor: null,
      lastReadAllBefore: null,
    };

    const s1 = notificationReducer(s0, { type: "readAll", before: "2026-07-01T10:01:00.000Z" });
    expect(s1.items.find((i) => i.id === "n-old")?.read).toBe(true);
    expect(s1.items.find((i) => i.id === "n-new")?.read).toBe(false);
    expect(s1.unreadCount).toBe(1);
    expect(s1.lastReadAllBefore).toBe("2026-07-01T10:01:00.000Z");
  });

  it("updates nextCursor on truncated sync, preserves it on non-truncated sync, and caps in-memory items at 120", () => {
    const s0 = createInitialNotificationState({
      items: [mkDto("n0", "2026-07-01T09:00:00.000Z", false)],
      unreadCount: 1,
      nextCursor: "old-cursor",
      syncedAt: "2026-07-01T09:00:00.000Z",
    });

    // Non-truncated sync merges and preserves old-cursor
    const s1 = notificationReducer(s0, {
      type: "synced",
      items: [mkDto("n1", "2026-07-01T10:00:00.000Z", false)],
      unreadCount: 2,
      truncated: false,
      nextCursor: null,
    });
    expect(s1.items.map((i) => i.id)).toEqual(["n1", "n0"]);
    expect(s1.nextCursor).toBe("old-cursor");

    // Truncated sync replaces list and refreshes nextCursor
    const s2 = notificationReducer(s1, {
      type: "synced",
      items: [mkDto("n-latest", "2026-07-01T12:00:00.000Z", false)],
      unreadCount: 60,
      truncated: true,
      nextCursor: "fresh-cursor-20",
    });
    expect(s2.items.map((i) => i.id)).toEqual(["n-latest"]);
    expect(s2.nextCursor).toBe("fresh-cursor-20");
    expect(s2.unreadCount).toBe(60);

    // Appending > MAX_IN_MEMORY_ITEMS caps array cleanly
    const many = Array.from({ length: MAX_IN_MEMORY_ITEMS + 25 }, (_, i) =>
      mkDto(`bulk-${i}`, new Date(Date.parse("2026-07-01T00:00:00.000Z") + i * 1000).toISOString()),
    );
    const s3 = notificationReducer(s2, { type: "appendPage", items: many, nextCursor: "c-next" });
    expect(s3.items).toHaveLength(MAX_IN_MEMORY_ITEMS);
    expect(s3.nextCursor).toBe("c-next");
  });
});
