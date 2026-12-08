"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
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

import { isSigningOutInThisTab } from "@/features/auth/client";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";

import { createInitialNotificationState, notificationReducer } from "./notification-reducer";
import { createTabCoordinator, type TabBusMessage, type TabCoordinator } from "./tab-coordinator";

const REALTIME_SOCKET_PATH = "/api/realtime";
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
  markRead: (id: string, scope: NotificationScope, wasUnreadHint?: boolean) => Promise<boolean>;
  markAllRead: () => Promise<void>;
  loadMore: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({
  initial,
  children,
}: {
  initial: NotificationInitialData;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [store, dispatch] = useReducer(
    notificationReducer,
    initial,
    createInitialNotificationState,
  );
  const { items, unreadCount, nextCursor, lastReadAllBefore } = store;

  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLeader, setIsLeader] = useState(false);

  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const coordinatorRef = useRef<TabCoordinator | null>(null);
  const lastSyncedAtRef = useRef<string>(initial.syncedAt);
  const knownIdsRef = useRef<Set<string>>(new Set(initial.items.map((i) => i.id)));
  const storeRef = useRef(store);
  storeRef.current = store;

  const applyIncoming = useCallback(
    (item: NotificationDTO, serverTime: string, showToast: boolean) => {
      const alreadySeen = knownIdsRef.current.has(item.id);
      knownIdsRef.current.add(item.id);
      if (serverTime > lastSyncedAtRef.current) lastSyncedAtRef.current = serverTime;

      dispatch({ type: "incoming", item, alreadySeen });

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

  const applyRead = useCallback((id: string, wasUnreadHint?: boolean) => {
    dispatch({ type: "read", id, wasUnreadHint });
  }, []);

  const applyReadAll = useCallback((before?: string) => {
    dispatch({ type: "readAll", before });
  }, []);

  const handleRoleChanged = useCallback(() => {
    toast.info("Your account role has been updated", {
      description: "Refreshing your portal session now.",
    });
    window.location.assign("/api/auth/refresh?next=/portal");
  }, []);

  const handleSessionRevoked = useCallback(
    (reason?: "logout" | "suspended" | "revoked" | "expired") => {
      if (reason === "logout") {
        // The tab that initiated logout is waiting on `DELETE /api/auth/session` to clear
        // the cookie before navigating to `/`; don't race or bounce it to `/portal`.
        if (isSigningOutInThisTab()) return;
        window.location.assign("/");
        return;
      }
      window.location.assign("/api/auth/refresh?next=/portal");
    },
    [],
  );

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
            dispatch({
              type: "synced",
              items: msg.items,
              unreadCount: msg.unreadCount,
              truncated: msg.truncated,
              nextCursor: msg.nextCursor,
            });
            break;
          case "session:role_changed":
            handleRoleChanged();
            break;
          case "session:revoked":
            handleSessionRevoked(msg.reason);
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
    // Hosts without the custom Socket.IO server (e.g. Vercel) set this to "false": the list still
    // loads on each page render, it just doesn't update live.
    if (process.env.NEXT_PUBLIC_REALTIME_ENABLED === "false") return;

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
        dispatch({
          type: "synced",
          items: res.items,
          unreadCount: res.unreadCount,
          truncated: res.truncated,
          nextCursor: res.nextCursor,
        });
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
      } else if (err.message === "forbidden" || err.message === "too_many_connections") {
        // Role promoted out of Student/Alumni/Teacher or concurrent connection cap hit: stop hammering.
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
      socket.disconnect();
      coordinatorRef.current?.post({ type: "session:revoked", reason });
      handleSessionRevoked(reason);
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
    async (id: string, scope: NotificationScope, wasUnreadHint?: boolean): Promise<boolean> => {
      const currentItems = storeRef.current.items;
      const existing = currentItems.find((item) => item.id === id);
      const decremented = existing ? !existing.read : Boolean(wasUnreadHint);
      setError(null);
      applyRead(id, wasUnreadHint);

      const rollback = (message: string) => {
        dispatch({ type: "rollbackRead", id, decremented });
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

    const snap = storeRef.current;
    const flippedIds = new Set(snap.items.filter((i) => !i.read).map((i) => i.id));
    const prevUnread = snap.unreadCount;
    const prevBefore = snap.lastReadAllBefore;
    applyReadAll();

    const rollback = (message: string) => {
      dispatch({ type: "rollbackReadAll", flippedIds, prevUnread, prevBefore });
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
  }, [markingAll, applyReadAll]);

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
      dispatch({ type: "appendPage", items: body.data.items, nextCursor: body.data.nextCursor });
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
