import type { NotificationDTO, NotificationInitialData } from "@eee/schemas";

export const MAX_IN_MEMORY_ITEMS = 120;

export type NotificationStoreState = {
  items: NotificationDTO[];
  unreadCount: number;
  nextCursor: string | null;
  lastReadAllBefore: string | null;
};

export type NotificationStoreAction =
  | { type: "incoming"; item: NotificationDTO; alreadySeen: boolean }
  | { type: "read"; id: string; wasUnreadHint?: boolean }
  | { type: "rollbackRead"; id: string; decremented: boolean }
  | { type: "readAll"; before?: string }
  | {
      type: "rollbackReadAll";
      flippedIds: ReadonlySet<string>;
      prevUnread: number;
      prevBefore: string | null;
    }
  | {
      type: "synced";
      items: NotificationDTO[];
      unreadCount: number;
      truncated: boolean;
      nextCursor: string | null;
    }
  | { type: "appendPage"; items: NotificationDTO[]; nextCursor: string | null };

export function mergeNotifications(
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

export function createInitialNotificationState(
  initial: NotificationInitialData,
): NotificationStoreState {
  return {
    items: initial.items,
    unreadCount: initial.unreadCount,
    nextCursor: initial.nextCursor,
    lastReadAllBefore: null,
  };
}

/**
 * Pure state reducer for client notification state.
 * Keeping items + unreadCount + cursors together eliminates nested `setState` calls
 * inside updaters (preventing React 19 StrictMode double-decrements).
 */
export function notificationReducer(
  state: NotificationStoreState,
  action: NotificationStoreAction,
): NotificationStoreState {
  switch (action.type) {
    case "incoming": {
      const items = mergeNotifications(state.items, [action.item]);
      const unreadCount =
        !action.alreadySeen && !action.item.read ? state.unreadCount + 1 : state.unreadCount;
      return { ...state, items, unreadCount };
    }

    case "read": {
      let foundInItems = false;
      let wasUnreadInItems = false;
      const items = state.items.map((item) => {
        if (item.id === action.id) {
          foundInItems = true;
          if (!item.read) {
            wasUnreadInItems = true;
            return { ...item, read: true };
          }
        }
        return item;
      });
      const shouldDecrement = wasUnreadInItems || (!foundInItems && Boolean(action.wasUnreadHint));
      if (!wasUnreadInItems && !shouldDecrement) return state;
      return {
        ...state,
        items,
        unreadCount: shouldDecrement ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
      };
    }

    case "rollbackRead": {
      const items = state.items.map((item) =>
        item.id === action.id ? { ...item, read: false } : item,
      );
      return {
        ...state,
        items,
        unreadCount: action.decremented ? state.unreadCount + 1 : state.unreadCount,
      };
    }

    case "readAll": {
      const { before } = action;
      const items = state.items.map((item) =>
        !before || item.createdAt <= before ? { ...item, read: true } : item,
      );
      const unreadCount = before ? items.filter((item) => !item.read).length : 0;
      const lastReadAllBefore =
        before && (!state.lastReadAllBefore || before > state.lastReadAllBefore)
          ? before
          : state.lastReadAllBefore;
      return { ...state, items, unreadCount, lastReadAllBefore };
    }

    case "rollbackReadAll": {
      const items =
        action.flippedIds.size > 0
          ? state.items.map((item) =>
              action.flippedIds.has(item.id) ? { ...item, read: false } : item,
            )
          : state.items;
      return {
        ...state,
        items,
        unreadCount: state.unreadCount + action.prevUnread,
        lastReadAllBefore: action.prevBefore,
      };
    }

    case "synced": {
      const items = action.truncated ? action.items : mergeNotifications(state.items, action.items);
      return {
        ...state,
        items,
        unreadCount: action.unreadCount,
        nextCursor: action.truncated ? action.nextCursor : state.nextCursor,
      };
    }

    case "appendPage": {
      return {
        ...state,
        items: mergeNotifications(state.items, action.items),
        nextCursor: action.nextCursor,
      };
    }
  }
}
