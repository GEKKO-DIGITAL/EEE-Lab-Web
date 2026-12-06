import Image from "next/image";
import Link from "next/link";
import { MapPin, Video } from "lucide-react";

import { EVENT_TYPE_LABEL, type EventPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { formatDay, formatMonth, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function EventCard({
  event,
  className,
  href,
  registered = false,
}: {
  event: EventPublic;
  className?: string;
  href?: string;
  registered?: boolean;
}) {
  const past = new Date(event.startAt).getTime() < Date.now();
  return (
    <Link
      href={href ?? `/events/${event.slug}`}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group flex flex-col overflow-hidden rounded-xl border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      <div className="bg-surface-2 relative aspect-[16/9] w-full">
        {event.coverUrl ? (
          <Image
            src={event.coverUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
          />
        ) : (
          <div className="dotted-slot absolute inset-0" />
        )}
        <div className="bg-background/90 absolute left-3 top-3 flex flex-col items-center rounded-lg px-2.5 py-1.5 text-center shadow-sm backdrop-blur">
          <span className="num text-primary text-[10px] font-semibold uppercase tracking-wider">
            {formatMonth(event.startAt)}
          </span>
          <span className="num text-xl font-semibold leading-none">{formatDay(event.startAt)}</span>
        </div>
        {registered ? (
          <Badge className="bg-primary text-primary-foreground absolute right-3 top-3">
            You're registered
          </Badge>
        ) : event.registrationOpen && !past ? (
          <Badge className="bg-success text-success-foreground absolute right-3 top-3">
            Registration open
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 p-4">
        <span className="num text-muted-foreground text-[11px] font-semibold uppercase tracking-[0.14em]">
          {EVENT_TYPE_LABEL[event.type]} · {formatTime(event.startAt)}
        </span>
        <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-semibold leading-snug">
          {event.title}
        </span>
        <span className="text-muted-foreground flex items-center gap-1.5 truncate text-[13px]">
          {event.isOnline ? (
            <Video className="size-3.5 shrink-0" />
          ) : (
            <MapPin className="size-3.5 shrink-0" />
          )}
          <span className="truncate">
            {event.isOnline ? "Online" : (event.location ?? "Venue to be announced")}
          </span>
        </span>
      </div>
    </Link>
  );
}
