import Image from "next/image";
import Link from "next/link";
import { Pin } from "lucide-react";

import type { NewsPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<NewsPublic["kind"], string> = {
  news: "News",
  notice: "Notice",
  announcement: "Announcement",
  achievement: "Achievement",
};

export function NewsCard({
  item,
  className,
  href,
  compact = false,
}: {
  item: NewsPublic;
  className?: string;
  href?: string;
  compact?: boolean;
}) {
  const link = href ?? `/news/${item.slug}`;
  if (compact || !item.coverUrl) {
    return (
      <Link
        href={link}
        className={cn(
          "reveal glow-card bg-card hover:bg-accent/40 group flex gap-4 rounded-xl border p-4 transition-colors",
          className,
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-center gap-2 text-[11px]">
            <Badge
              variant="outline"
              className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
            >
              {KIND_LABEL[item.kind]}
            </Badge>
            <span className="num text-muted-foreground">{formatDate(item.publishedAt)}</span>
            {item.pinned ? <Pin className="text-copper size-3" /> : null}
          </span>
          <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-semibold leading-snug">
            {item.title}
          </span>
          {item.excerpt ? (
            <span className="text-muted-foreground line-clamp-2 text-[13px]">{item.excerpt}</span>
          ) : null}
        </div>
      </Link>
    );
  }
  return (
    <Link
      href={link}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group flex flex-col overflow-hidden rounded-xl border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      <div className="bg-surface-2 relative aspect-[16/9] w-full">
        <Image
          src={item.coverUrl}
          alt=""
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col gap-1.5 p-4">
        <span className="flex items-center gap-2 text-[11px]">
          <Badge
            variant="outline"
            className="num h-5 rounded px-1.5 text-[10px] uppercase tracking-wider"
          >
            {KIND_LABEL[item.kind]}
          </Badge>
          <span className="num text-muted-foreground">{formatDate(item.publishedAt)}</span>
          {item.pinned ? <Pin className="text-copper size-3" /> : null}
        </span>
        <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-semibold leading-snug">
          {item.title}
        </span>
        {item.excerpt ? (
          <span className="text-muted-foreground line-clamp-2 text-[13px]">{item.excerpt}</span>
        ) : null}
      </div>
    </Link>
  );
}
