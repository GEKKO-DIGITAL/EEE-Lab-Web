"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2, WifiOff } from "lucide-react";
import { useQueryState } from "nuqs";

import {
  NOTIFICATION_CATEGORY_LABEL,
  type NotificationCategory,
  type NotificationDTO,
} from "@eee/schemas";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useNotifications } from "@/features/notifications/client/notifications-provider";
import {
  NOTIFICATION_FILTER_VALUES,
  notificationCategoryParser,
  type NotificationFilterValue,
} from "@/features/notifications/params";
import { cn } from "@/lib/utils";

const FILTER_CATEGORIES: Array<{ value: NotificationFilterValue; label: string }> =
  NOTIFICATION_FILTER_VALUES.map((value) => ({
    value,
    label: value === "all" ? "All" : NOTIFICATION_CATEGORY_LABEL[value],
  }));

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function NotificationCenter() {
  const ctx = useNotifications();
  const router = useRouter();
  const [category, setCategory] = useQueryState("category", notificationCategoryParser);
  const [filteredItems, setFilteredItems] = useState<NotificationDTO[] | null>(null);
  const [loadedCategory, setLoadedCategory] = useState<string>("all");
  const [filteredCursor, setFilteredCursor] = useState<string | null>(null);
  const [filterLoading, setFilterLoading] = useState(false);
  const [loadingMoreFiltered, setLoadingMoreFiltered] = useState(false);
  const [filterError, setFilterError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const loadMoreAbortRef = useRef<AbortController | null>(null);

  // Sync filtered list whenever the URL `?category=` changes, aborting stale in-flight fetches.
  useEffect(() => {
    abortRef.current?.abort();
    loadMoreAbortRef.current?.abort();
    setFilterError(null);
    setLoadingMoreFiltered(false);

    if (category === "all") {
      setFilteredItems(null);
      setLoadedCategory("all");
      setFilteredCursor(null);
      setFilterLoading(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setFilterLoading(true);
    setFilteredItems(null);
    setFilteredCursor(null);

    void (async () => {
      try {
        const res = await fetch(`/api/portal/notifications?limit=20&category=${category}`, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body = (await res.json()) as
          | { ok: true; data: { items: NotificationDTO[]; nextCursor: string | null } }
          | { ok: false; error: { description: string } };
        if (controller.signal.aborted) return;
        if (!res.ok || !body.ok) {
          setFilterError(!body.ok ? body.error.description : "Could not filter notifications.");
          return;
        }
        setFilteredItems(body.data.items);
        setLoadedCategory(category);
        setFilteredCursor(body.data.nextCursor);
      } catch (err) {
        if ((err as { name?: string }).name === "AbortError") return;
        setFilterError("Could not load notifications for this category.");
      } finally {
        if (!controller.signal.aborted) {
          setLoadedCategory(category);
          setFilterLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [category]);

  // Merge live Socket.IO pushes and read/markAllRead updates directly into filtered views.
  const visibleItems = useMemo(() => {
    if (!ctx) return [];
    if (category === "all") return ctx.items;

    const liveMatching = ctx.items.filter((i) => i.category === (category as NotificationCategory));
    const liveReadById = new Map(ctx.items.map((i) => [i.id, i.read]));
    const byId = new Map<string, NotificationDTO>();

    for (const item of filteredItems ?? []) {
      const liveRead = liveReadById.get(item.id);
      const readByWatermark =
        ctx.lastReadAllBefore !== null && item.createdAt <= ctx.lastReadAllBefore;
      byId.set(item.id, {
        ...item,
        read: item.read || Boolean(liveRead) || readByWatermark,
      });
    }
    for (const item of liveMatching) {
      byId.set(item.id, item);
    }

    return [...byId.values()].sort((a, b) => {
      if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }, [ctx, category, filteredItems]);

  if (!ctx) return null;

  const {
    unreadCount,
    nextCursor,
    connectionState,
    loadingMore,
    markingAll,
    error,
    markRead,
    markAllRead,
    loadMore,
  } = ctx;

  const loadMoreFiltered = async () => {
    if (category === "all") {
      await loadMore();
      return;
    }
    if (!filteredCursor || filterLoading || loadingMoreFiltered) return;
    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    setLoadingMoreFiltered(true);
    setFilterError(null);
    try {
      const sp = new URLSearchParams({ limit: "20", cursor: filteredCursor, category });
      const res = await fetch(`/api/portal/notifications?${sp.toString()}`, {
        credentials: "same-origin",
        signal: controller.signal,
      });
      const body = (await res.json()) as
        | { ok: true; data: { items: NotificationDTO[]; nextCursor: string | null } }
        | { ok: false; error: { description: string } };
      if (controller.signal.aborted) return;
      if (!res.ok || !body.ok) {
        setFilterError(!body.ok ? body.error.description : "Could not load more notifications.");
        return;
      }
      setFilteredItems((prev) => {
        const map = new Map<string, NotificationDTO>();
        for (const i of prev ?? []) map.set(i.id, i);
        for (const i of body.data.items) map.set(i.id, i);
        return [...map.values()];
      });
      setFilteredCursor(body.data.nextCursor);
    } catch (err) {
      if ((err as { name?: string }).name === "AbortError") return;
      setFilterError("Could not load more notifications.");
    } finally {
      if (!controller.signal.aborted) setLoadingMoreFiltered(false);
    }
  };

  const handleOpen = (item: NotificationDTO) => {
    if (!item.read) {
      if (filteredItems) {
        setFilteredItems((prev) =>
          prev ? prev.map((x) => (x.id === item.id ? { ...x, read: true } : x)) : prev,
        );
      }
      void markRead(item.id, item.scope, true).then((ok) => {
        if (!ok) {
          setFilteredItems((prev) =>
            prev ? prev.map((x) => (x.id === item.id ? { ...x, read: false } : x)) : prev,
          );
        }
      });
    }
    router.push(item.href);
  };

  const activeError = filterError ?? error;
  const hasMore = category === "all" ? Boolean(nextCursor) : Boolean(filteredCursor);
  const isFetchingMore = category === "all" ? loadingMore : loadingMoreFiltered;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground text-sm">
            Real-time updates for your projects, events, notices, opportunities, and account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {connectionState === "offline" ? (
            <Badge variant="outline" className="gap-1.5">
              <WifiOff className="size-3" /> Reconnecting
            </Badge>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={unreadCount === 0 || markingAll}
            onClick={() => void markAllRead()}
          >
            {markingAll ? (
              <Loader2 className="mr-1.5 size-4 animate-spin" />
            ) : (
              <CheckCheck className="mr-1.5 size-4" />
            )}
            Mark all read{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter notifications">
        {FILTER_CATEGORIES.map((tab) => {
          const active = category === tab.value;
          return (
            <Button
              key={tab.value}
              type="button"
              aria-pressed={active}
              variant={active ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => void setCategory(tab.value)}
            >
              {tab.label}
            </Button>
          );
        })}
      </div>

      {activeError ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-4 py-3 text-sm"
        >
          {activeError}
        </div>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {!filterError && category !== "all" && (filterLoading || loadedCategory !== category) ? (
            <div aria-busy="true" className="divide-y">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="space-y-2 p-4">
                  <Skeleton className="h-4 w-56" />
                  <Skeleton className="h-3.5 w-full max-w-md" />
                </div>
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            hasMore ? (
              <EmptyState
                icon={Bell}
                title="Older notifications available"
                description="Recent items on this page were authored by you. Load the next page to see older updates."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isFetchingMore}
                    onClick={() => void loadMoreFiltered()}
                  >
                    {isFetchingMore ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                    Load older notifications
                  </Button>
                }
                className="rounded-none border-0"
              />
            ) : (
              <EmptyState
                icon={Bell}
                title="No notifications yet"
                description="When new notices, events, project reviews, or account updates arrive, they will show up here automatically."
                action={
                  category !== "all" ? (
                    <Button variant="outline" size="sm" onClick={() => void setCategory("all")}>
                      Show all notifications
                    </Button>
                  ) : undefined
                }
                className="rounded-none border-0"
              />
            )
          ) : (
            <ul className="divide-y" role="list">
              {visibleItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleOpen(item)}
                    className={cn(
                      "hover:bg-accent/50 flex w-full items-start gap-3.5 px-4 py-4 text-left transition-colors sm:px-5",
                      !item.read && "bg-primary/5",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2.5 shrink-0 rounded-full",
                        item.read ? "bg-transparent" : "bg-primary",
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className={cn("text-sm", !item.read && "font-semibold")}>{item.title}</p>
                        <time
                          dateTime={item.createdAt}
                          suppressHydrationWarning
                          className="num text-muted-foreground text-xs"
                        >
                          {formatDateTime(item.createdAt)}
                        </time>
                      </div>
                      <p className="text-muted-foreground text-sm">{item.body}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Badge variant="secondary" className="text-[11px]">
                          {NOTIFICATION_CATEGORY_LABEL[item.category]}
                        </Badge>
                        {item.actorName ? (
                          <span className="text-muted-foreground text-xs">by {item.actorName}</span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {hasMore && visibleItems.length > 0 ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            disabled={isFetchingMore}
            onClick={() => void loadMoreFiltered()}
          >
            {isFetchingMore ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Load older notifications
          </Button>
        </div>
      ) : null}
    </div>
  );
}
