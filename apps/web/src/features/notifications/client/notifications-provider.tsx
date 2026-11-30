"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";

import type {
  ClientToServerEvents,
  NotificationDTO,
  NotificationInitialData,
  NotificationScope,
  ServerToClientEvents,
} from "@eee/schemas";

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";

import { createTabCoordinator, type TabBusMessage, type TabCoordinator } from "./tab-coordinator";

const REALTIME_SOCKET_PATH = "/api/realtime";
const MAX_IN_MEMORY_ITEMS = 120;
const SOCKET_ACK_TIMEOUT_MS = 5_000;

export type ConnectionState = "connected" | "connecting" | "offline" | "follower";

export type NotificationsContextValue = {
  items: NotificationDTO[];
  unreadCount: number;
  nextCursor: string | null;
  lastReadAllBefore: string | null;
  connectionState: ConnectionState;
  loadingMore: boolean;
  markingAll: boolean;
  error: string | null;
  markRead: (id: string, scope: NotificationScope) => Promise<boolean>;
  markAllRead: () => Promise<void>;
  loadMore: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

function mergeNotifications(
  existing: readonly NotificationDTO[],
  incoming: readonly NotificationDTO[],
): NotificationDTO[] {
  const byId = new Map<string, NotificationDTO>();
  for (const item of existing) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()]
    .sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, MAX_IN_MEMORY_ITEMS);
}

export function NotificationsProvider({
  initial,
  children,
}: {
  initial: NotificationInitialData;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [items, setItems] = useState<NotificationDTO[]>(initial.items);
  const [unreadCount, setUnreadCount] = useState<number>(initial.unreadCount);
  const [nextCursor, setNextCursor] = useState<string | null>(initial.nextCursor);
  const [lastReadAllBefore, setLastReadAllBefore] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLeader, setIsLeader] = useState(false);

  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const coordinatorRef = useRef<TabCoordinator | null>(null);
  const lastSyncedAtRef = useRef<string>(initial.syncedAt);
  const knownIdsRef = useRef<Set<string>>(new Set(initial.items.map((i) => i.id)));
  const itemsRef = useRef<NotificationDTO[]>(items);
  const unreadRef = useRef<number>(unreadCount);
  itemsRef.current = items;
  unreadRef.current = unreadCount;

  const applyIncoming = useCallback(
    (item: NotificationDTO, serverTime: string, showToast: boolean) => {
      const alreadySeen = knownIdsRef.current.has(item.id);
      knownIdsRef.current.add(item.id);
      if (serverTime > lastSyncedAtRef.current) lastSyncedAtRef.current = serverTime;

      setItems((prev) => mergeNotifications(prev, [item]));
      if (!alreadySeen && !item.read) {
        setUnreadCount((c) => c + 1);
      }

      if (showToast && !alreadySeen) {
        toast.info(item.title, {
          description: item.body,
          action: {
            label: "View",
            onClick: () => router.push(item.href),
          },
        });
      }
    },
    [router],
  );

  const applyRead = useCallback((id: string) => {
    setItems((prev) => {
      let wasUnread = false;
      const next = prev.map((item) => {
        if (item.id === id && !item.read) {
          wasUnread = true;
          return { ...item, read: true };
        }
        return item;
      });
      if (wasUnread) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return next;
    });
  }, []);

  const applyReadAll = useCallback((before?: string) => {
    setItems((prev) => {
      const next = prev.map((item) =>
        !before || item.createdAt <= before ? { ...item, read: true } : item,
      );
      if (before) {
        const remainingNewerUnread = next.filter((item) => !item.read).length;
        setUnreadCount(remainingNewerUnread);
      } else {
        setUnreadCount(0);
      }
      return next;
    });
    if (before) {
      setLastReadAllBefore((prev) => (!prev || before > prev ? before : prev));
    }
  }, []);

  const handleRoleChanged = useCallback(() => {
    toast.info("Your account role has been updated", {
      description: "Refreshing your portal session now.",
    });
    window.location.assign("/api/auth/refresh?next=/portal");
  }, []);

  const handleSessionRevoked = useCallback(() => {
    window.location.assign("/api/auth/refresh?next=/portal");
  }, []);

  // Multi-tab coordinator: elects strictly 1 leader tab to hold the Socket.IO connection.
  useEffect(() => {
    const coordinator = createTabCoordinator({
      onLeadershipChange(leader) {
        setIsLeader(leader);
        if (!leader) setConnectionState("follower");
      },
      onMessage(msg: TabBusMessage) {
        switch (msg.type) {
          case "notification:new":
            applyIncoming(msg.item, msg.serverTime, false);
            break;
          case "notification:read":
            applyRead(msg.id);
            break;
          case "notification:read_all":
            applyReadAll(msg.before);
            break;
          case "notification:synced":
            for (const i of msg.items) knownIdsRef.current.add(i.id);
            if (msg.serverTime > lastSyncedAtRef.current) lastSyncedAtRef.current = msg.serverTime;
            setItems((prev) => (msg.truncated ? msg.items : mergeNotifications(prev, msg.items)));
            if (msg.truncated) setNextCursor(msg.nextCursor);
            setUnreadCount(msg.unreadCount);
            break;
          case "session:role_changed":
            handleRoleChanged();
            break;
          case "session:revoked":
            handleSessionRevoked();
            break;
        }
      },
    });
    coordinatorRef.current = coordinator;
    return () => {
      coordinator.dispose();
      coordinatorRef.current = null;
    };
  }, [applyIncoming, applyRead, applyReadAll, handleRoleChanged, handleSessionRevoked]);

  // Leader tab Socket.IO lifecycle (zero polling; lightweight `since` catch-up on connect).
  useEffect(() => {
    if (!isLeader) return;

    setConnectionState("connecting");
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: REALTIME_SOCKET_PATH,
      transports: ["websocket"],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30_000,
      randomizationFactor: 0.5,
    });
    socketRef.current = socket;

    const onConnect = () => {
      setConnectionState("connected");
      setError(null);

      // Sync any events emitted during the SSR -> WS boot gap, leader failover, or reconnect.
      const since = lastSyncedAtRef.current;
      socket.emit("notification:sync", { since }, (res) => {
        if (!res.ok) return;
        for (const i of res.items) knownIdsRef.current.add(i.id);
        if (res.serverTime > lastSyncedAtRef.current) lastSyncedAtRef.current = res.serverTime;
        setItems((prev) => (res.truncated ? res.items : mergeNotifications(prev, res.items)));
        if (res.truncated) setNextCursor(res.nextCursor);
        setUnreadCount(res.unreadCount);
        coordinatorRef.current?.post({
          type: "notification:synced",
          items: res.items,
          unreadCount: res.unreadCount,
          truncated: res.truncated,
          nextCursor: res.nextCursor,
          serverTime: res.serverTime,
        });
      });
    };

    const onDisconnect = () => {
      setConnectionState("offline");
    };

    const onConnectError = (err: Error) => {
      setConnectionState("offline");
      if (
        err.message === "unauthenticated" ||
        err.message === "session_revoked" ||
        err.message === "suspended"
      ) {
        socket.disconnect();
        handleSessionRevoked();
      } else if (err.message === "forbidden") {
        // E.g. role promoted out of Student/Alumni/Teacher: stop reconnecting.
        socket.disconnect();
      }
    };

    const onNew = ({ item, serverTime }: { item: NotificationDTO; serverTime: string }) => {
      applyIncoming(item, serverTime, true);
      coordinatorRef.current?.post({ type: "notification:new", item, serverTime });
    };

    const onRead = ({ id, scope }: { id: string; scope: NotificationScope }) => {
      applyRead(id);
      coordinatorRef.current?.post({ type: "notification:read", id, scope });
    };

    const onReadAll = ({ before }: { before: string }) => {
      applyReadAll(before);
      coordinatorRef.current?.post({ type: "notification:read_all", before });
    };

    const onRoleChanged = ({ nextRole }: { nextRole: string }) => {
      coordinatorRef.current?.post({ type: "session:role_changed", nextRole });
      handleRoleChanged();
    };

    const onRevoked = ({ reason }: { reason: "logout" | "suspended" | "revoked" | "expired" }) => {
      coordinatorRef.current?.post({ type: "session:revoked", reason });
      handleSessionRevoked();
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    socket.on("notification:new", onNew);
    socket.on("notification:read", onRead);
    socket.on("notification:read_all", onReadAll);
    socket.on("session:role_changed", onRoleChanged);
    socket.on("session:revoked", onRevoked);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      socket.off("notification:new", onNew);
      socket.off("notification:read", onRead);
      socket.off("notification:read_all", onReadAll);
      socket.off("session:role_changed", onRoleChanged);
      socket.off("session:revoked", onRevoked);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isLeader, applyIncoming, applyRead, applyReadAll, handleRoleChanged, handleSessionRevoked]);

  const markRead = useCallback(
    async (id: string, scope: NotificationScope): Promise<boolean> => {
      const wasUnread = itemsRef.current.some((item) => item.id === id && !item.read);
      setError(null);
      applyRead(id);

      // Functional rollback preserves any live pushes that arrived while markRead was in flight.
      const rollback = (message: string) => {
        if (wasUnread) {
          setItems((prev) =>
            prev.map((item) => (item.id === id ? { ...item, read: false } : item)),
          );
          setUnreadCount((c) => c + 1);
        }
        setError(message);
      };

      const socket = socketRef.current;
      if (socket?.connected) {
        const socketRes = await new Promise<{ timedOut: boolean; ok: boolean }>((resolve) => {
          socket
            .timeout(SOCKET_ACK_TIMEOUT_MS)
            .emit("notification:mark_read", { id, scope }, (err, res) => {
              if (err) {
                resolve({ timedOut: true, ok: false });
              } else {
                resolve({ timedOut: false, ok: Boolean(res?.ok) });
              }
            });
        });
        if (!socketRes.timedOut) {
          if (!socketRes.ok) {
            rollback("Could not update notification right now.");
            return false;
          }
          coordinatorRef.current?.post({ type: "notification:read", id, scope });
          return true;
        }
      }

      const res = await markNotificationReadAction({ id, scope });
      if (!res.ok) {
        rollback(res.error.description);
        return false;
      }
      coordinatorRef.current?.post({ type: "notification:read", id, scope });
      return true;
    },
    [applyRead],
  );

  const markAllRead = useCallback(async () => {
    if (markingAll) return;
    setMarkingAll(true);
    setError(null);

    const flippedIds = new Set(itemsRef.current.filter((i) => !i.read).map((i) => i.id));
    const prevUnread = unreadRef.current;
    const prevBefore = lastReadAllBefore;
    // Optimistically mark all currently loaded items read (clock-skew independent).
    applyReadAll();

    // Functional rollback preserves any live notifications pushed while markAllRead was in flight.
    const rollback = (message: string) => {
      if (flippedIds.size > 0) {
        setItems((prev) =>
          prev.map((item) => (flippedIds.has(item.id) ? { ...item, read: false } : item)),
        );
      }
      setUnreadCount((c) => c + prevUnread);
      setLastReadAllBefore(prevBefore);
      setError(message);
    };

    try {
      const socket = socketRef.current;
      if (socket?.connected) {
        const socketRes = await new Promise<{
          timedOut: boolean;
          ok: boolean;
          before?: string;
        }>((resolve) => {
          socket.timeout(SOCKET_ACK_TIMEOUT_MS).emit("notification:mark_all_read", (err, ack) => {
            if (err) {
              resolve({ timedOut: true, ok: false });
            } else {
              resolve({ timedOut: false, ok: Boolean(ack?.ok), before: ack?.before });
            }
          });
        });
        if (!socketRes.timedOut) {
          if (!socketRes.ok || !socketRes.before) {
            rollback("Could not mark all notifications as read.");
            return;
          }
          applyReadAll(socketRes.before);
          coordinatorRef.current?.post({ type: "notification:read_all", before: socketRes.before });
          return;
        }
      }
      const res = await markAllNotificationsReadAction();
      if (!res.ok) {
        rollback(res.error.description);
        return;
      }
      applyReadAll(res.data.before);
      coordinatorRef.current?.post({ type: "notification:read_all", before: res.data.before });
    } finally {
      setMarkingAll(false);
    }
  }, [markingAll, lastReadAllBefore, applyReadAll]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !nextCursor) return;
    setLoadingMore(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ limit: "20", cursor: nextCursor });
      const res = await fetch(`/api/portal/notifications?${sp.toString()}`, {
        credentials: "same-origin",
      });
      const body = (await res.json()) as
        | { ok: true; data: { items: NotificationDTO[]; nextCursor: string | null } }
        | { ok: false; error: { description: string } };
      if (!res.ok || !body.ok) {
        setError(!body.ok ? body.error.description : "Could not load older notifications.");
        return;
      }
      for (const item of body.data.items) knownIdsRef.current.add(item.id);
      setItems((prev) => mergeNotifications(prev, body.data.items));
      setNextCursor(body.data.nextCursor);
    } catch {
      setError("Could not load older notifications. Check your connection.");
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, nextCursor]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      items,
      unreadCount,
      nextCursor,
      lastReadAllBefore,
      connectionState,
      loadingMore,
      markingAll,
      error,
      markRead,
      markAllRead,
      loadMore,
    }),
    [
      items,
      unreadCount,
      nextCursor,
      lastReadAllBefore,
      connectionState,
      loadingMore,
      markingAll,
      error,
      markRead,
      markAllRead,
      loadMore,
    ],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue | null {
  return useContext(NotificationsContext);
}
