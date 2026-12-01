"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, WifiOff } from "lucide-react";

import { NOTIFICATION_CATEGORY_LABEL, type NotificationDTO } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useNotifications } from "@/features/notifications/client/notifications-provider";
import { cn } from "@/lib/utils";

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
  });
}

export function NotificationBell() {
  const ctx = useNotifications();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Only Student, Alumni, and Teacher mount NotificationsProvider; admins render nothing.
  if (!ctx) return null;

  const { items, unreadCount, connectionState, markingAll, error, markRead, markAllRead } = ctx;
  const previewItems = items.slice(0, 12);
  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  const handleItemClick = async (item: NotificationDTO) => {
    setOpen(false);
    if (!item.read) {
      void markRead(item.id, item.scope);
    }
    router.push(item.href);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
          data-testid="notification-bell"
        >
          <Bell className="size-4" />
          {unreadCount > 0 ? (
            <span
              data-testid="notification-badge"
              className="num bg-primary text-primary-foreground pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none"
            >
              {badgeLabel}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {connectionState === "offline" ? (
              <span
                className="text-muted-foreground inline-flex items-center gap-1 text-[11px]"
                title="Reconnecting to live updates"
              >
                <WifiOff className="size-3" /> Reconnecting
              </span>
            ) : null}
          </div>
          {unreadCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={markingAll}
              onClick={() => void markAllRead()}
            >
              <CheckCheck className="mr-1 size-3.5" />
              Mark all read
            </Button>
          ) : null}
        </div>

        {error ? (
          <div
            className="bg-destructive/10 text-destructive border-b px-4 py-2 text-xs"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <div className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain">
          {previewItems.length === 0 ? (
            <div className="text-muted-foreground px-4 py-10 text-center text-sm">
              You&apos;re all caught up. New updates will appear here live.
            </div>
          ) : (
            <ul className="divide-y" role="list">
              {previewItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className={cn(
                      "hover:bg-accent/60 flex w-full items-start gap-3 px-4 py-3 text-left transition-colors",
                      !item.read && "bg-primary/5",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        item.read ? "bg-transparent" : "bg-primary",
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className={cn("truncate text-sm", !item.read && "font-medium")}>
                          {item.title}
                        </p>
                        <time
                          dateTime={item.createdAt}
                          suppressHydrationWarning
                          className="num text-muted-foreground shrink-0 text-[11px]"
                        >
                          {formatRelativeTime(item.createdAt)}
                        </time>
                      </div>
                      <p className="text-muted-foreground line-clamp-2 text-xs">{item.body}</p>
                      <div className="flex items-center gap-2 pt-0.5">
                        <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                          {NOTIFICATION_CATEGORY_LABEL[item.category]}
                        </Badge>
                        {item.actorName ? (
                          <span className="text-muted-foreground truncate text-[11px]">
                            by {item.actorName}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t px-4 py-2.5 text-center">
          <Link
            href="/portal/notifications"
            onClick={() => setOpen(false)}
            className="text-primary text-xs font-medium hover:underline"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
