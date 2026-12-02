"use client";

import type { NotificationDTO, NotificationScope } from "@eee/schemas";

export type TabBusMessage =
  | { type: "notification:new"; item: NotificationDTO; serverTime: string }
  | { type: "notification:read"; id: string; scope: NotificationScope }
  | { type: "notification:read_all"; before: string }
  | {
      type: "notification:synced";
      items: NotificationDTO[];
      unreadCount: number;
      truncated: boolean;
      nextCursor: string | null;
      serverTime: string;
    }
  | { type: "session:role_changed"; nextRole: string }
  | { type: "session:revoked"; reason: "logout" | "suspended" | "revoked" | "expired" };

const CHANNEL_NAME = "eee-notifications-v1";
const LOCK_NAME = "eee-notifications-leader-v1";
const STORAGE_KEY = "eee-notifications-tab-msg";

export interface TabCoordinator {
  post(msg: TabBusMessage): void;
  dispose(): void;
}

/**
 * Coordinates multiple open browser tabs of the same origin:
 * - Uses Web Locks API so strictly 1 leader tab maintains the Socket.IO connection.
 * - Broadcasts live updates, read state, and session changes across tabs via BroadcastChannel
 *   (falling back to localStorage storage events where BroadcastChannel is absent).
 * - If the leader tab closes, the lock releases automatically and a follower takes over.
 */
export function createTabCoordinator(opts: {
  onLeadershipChange: (isLeader: boolean) => void;
  onMessage: (msg: TabBusMessage) => void;
}): TabCoordinator {
  const tabId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  let disposed = false;
  let releaseLock: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;

  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ sender?: string; msg?: TabBusMessage }>) => {
      if (disposed || !event.data?.msg || event.data.sender === tabId) return;
      opts.onMessage(event.data.msg);
    };
  }

  const onStorage = (e: StorageEvent) => {
    if (disposed || e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue) as { sender?: string; msg?: TabBusMessage };
      if (!parsed.msg || parsed.sender === tabId) return;
      opts.onMessage(parsed.msg);
    } catch {
      /* ignore malformed storage payloads */
    }
  };
  if (!channel && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  // Acquire exclusive leadership lock (falls back to leader if Web Locks API is unsupported).
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    opts.onLeadershipChange(false);
    void navigator.locks
      .request(LOCK_NAME, () => {
        if (disposed) return;
        opts.onLeadershipChange(true);
        return new Promise<void>((resolve) => {
          releaseLock = resolve;
        });
      })
      .catch(() => {
        if (!disposed) opts.onLeadershipChange(true);
      });
  } else {
    opts.onLeadershipChange(true);
  }

  return {
    post(msg) {
      if (disposed) return;
      const envelope = { sender: tabId, msg, ts: Date.now() };
      if (channel) {
        try {
          channel.postMessage(envelope);
        } catch {
          /* channel closed */
        }
        return;
      }
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
        } catch {
          /* storage quota or private mode */
        }
      }
    },
    dispose() {
      disposed = true;
      releaseLock?.();
      releaseLock = null;
      channel?.close();
      channel = null;
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
      }
    },
  };
}
