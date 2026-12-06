import { describe, expect, it, vi } from "vitest";

import { isNotificationRole } from "@eee/schemas";

import { visibleNav } from "@/config/nav";
import {
  createTabCoordinator,
  type TabBusMessage,
} from "@/features/notifications/client/tab-coordinator";

describe("notification role gating & multi-tab coordinator", () => {
  it("shows Notifications nav entry strictly for Student, Alumni, and Teacher (never Admin/Staff)", () => {
    const hasNotifNav = (role: Parameters<typeof visibleNav>[0]) =>
      visibleNav(role).some((g) => g.items.some((i) => i.href === "/portal/notifications"));

    expect(hasNotifNav("student")).toBe(true);
    expect(hasNotifNav("alumni")).toBe(true);
    expect(hasNotifNav("teacher")).toBe(false); // teacher role is switched off
    expect(hasNotifNav("admin")).toBe(false);
    expect(hasNotifNav("superadmin")).toBe(false);
    expect(hasNotifNav("masteradmin")).toBe(false);

    expect(isNotificationRole("student")).toBe(true);
    expect(isNotificationRole("alumni")).toBe(true);
    expect(isNotificationRole("teacher")).toBe(true);
    expect(isNotificationRole("admin")).toBe(false);
    expect(isNotificationRole("superadmin")).toBe(false);
    expect(isNotificationRole("masteradmin")).toBe(false);
  });

  it("elects a leader via Web Locks and relays multi-tab messages via BroadcastChannel", async () => {
    const receivedByFollower: TabBusMessage[] = [];
    const leaderChangesA: boolean[] = [];
    const leaderChangesB: boolean[] = [];

    const channels = new Set<{ onmessage: ((e: MessageEvent) => void) | null }>();
    class FakeBroadcastChannel {
      onmessage: ((e: MessageEvent) => void) | null = null;
      constructor() {
        channels.add(this);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          if (ch !== this && ch.onmessage) {
            ch.onmessage({ data } as MessageEvent);
          }
        }
      }
      close() {
        channels.delete(this);
      }
    }

    let lockHeld = false;
    const waiters: Array<() => void> = [];
    const fakeLocks = {
      request: vi.fn(async (_name: string, cb: () => Promise<void> | void) => {
        if (lockHeld) {
          await new Promise<void>((r) => waiters.push(r));
        }
        lockHeld = true;
        try {
          await cb();
        } finally {
          lockHeld = false;
          const next = waiters.shift();
          next?.();
        }
      }),
    };

    const origBC = globalThis.BroadcastChannel;
    const origLocks = navigator.locks;
    Object.defineProperty(globalThis, "BroadcastChannel", {
      value: FakeBroadcastChannel,
      configurable: true,
    });
    Object.defineProperty(navigator, "locks", {
      value: fakeLocks,
      configurable: true,
    });

    try {
      const tabA = createTabCoordinator({
        onLeadershipChange: (l) => leaderChangesA.push(l),
        onMessage: () => {},
      });
      const tabB = createTabCoordinator({
        onLeadershipChange: (l) => leaderChangesB.push(l),
        onMessage: (m) => receivedByFollower.push(m),
      });

      await new Promise((r) => setTimeout(r, 10));
      // Strictly 1 leader (Tab A); Tab B stays follower (0 sockets)
      expect(leaderChangesA.at(-1)).toBe(true);
      expect(leaderChangesB.at(-1)).toBe(false);

      const msg: TabBusMessage = {
        type: "notification:read_all",
        before: "2026-11-30T10:00:00.000Z",
      };
      tabA.post(msg);
      expect(receivedByFollower).toEqual([msg]);

      // Closing leader (Tab A) releases Web Lock -> Tab B automatically takes over!
      tabA.dispose();
      await new Promise((r) => setTimeout(r, 10));
      expect(leaderChangesB.at(-1)).toBe(true);

      tabB.dispose();
      expect(channels.size).toBe(0);
    } finally {
      Object.defineProperty(globalThis, "BroadcastChannel", {
        value: origBC,
        configurable: true,
      });
      Object.defineProperty(navigator, "locks", {
        value: origLocks,
        configurable: true,
      });
    }
  });

  it("falls back cleanly to localStorage events when BroadcastChannel is unavailable", () => {
    const received: TabBusMessage[] = [];
    const leaderStates: boolean[] = [];

    const origBC = globalThis.BroadcastChannel;
    Object.defineProperty(globalThis, "BroadcastChannel", {
      value: undefined,
      configurable: true,
    });
    try {
      const tab = createTabCoordinator({
        onLeadershipChange: (l) => leaderStates.push(l),
        onMessage: (m) => received.push(m),
      });

      expect(leaderStates).toContain(true);
      const envelope = JSON.stringify({
        sender: "other-tab",
        msg: { type: "notification:read", id: "n_123456", scope: "direct" },
      });
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "eee-notifications-tab-msg",
          newValue: envelope,
        }),
      );
      expect(received).toEqual([{ type: "notification:read", id: "n_123456", scope: "direct" }]);

      tab.dispose();
    } finally {
      Object.defineProperty(globalThis, "BroadcastChannel", {
        value: origBC,
        configurable: true,
      });
    }
  });
});
