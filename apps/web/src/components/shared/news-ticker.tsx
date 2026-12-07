import Link from "next/link";
import { Megaphone } from "lucide-react";

import { listNews } from "@/features/news/news.repo";
import { formatDate } from "@/lib/format";

const KIND_LABEL: Record<string, string> = {
  news: "News",
  notice: "Notice",
  announcement: "Announcement",
  achievement: "Achievement",
};

/**
 * "Latest" band under the hero: the three newest public news items scroll right to left.
 * Straight from Firestore, so publishing, editing or unpublishing news in the dashboard updates it:
 * the news actions revalidate "/" on every save. Hover or keyboard focus pauses it; for
 * reduced-motion visitors it becomes a static, horizontally scrollable row. With no news yet, the
 * band stays in place with a short placeholder line.
 */
export async function NewsTicker() {
  const { items } = await listNews({ role: null, limit: 3 });

  const row = (copy: number) => (
    <ul
      className="ticker-row flex shrink-0 items-center gap-10 pr-10"
      aria-hidden={copy > 0 ? true : undefined}
    >
      {items.map((n) => (
        <li key={`${copy}-${n.id}`} className="flex shrink-0 items-center gap-3 text-sm">
          <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
            {KIND_LABEL[n.kind] ?? "News"}
          </span>
          <Link
            href={`/news/${n.slug}`}
            tabIndex={copy > 0 ? -1 : undefined}
            className="hover:text-primary font-medium hover:underline"
          >
            {n.title}
          </Link>
          {n.publishedAt ? (
            <span className="num text-muted-foreground text-xs">{formatDate(n.publishedAt)}</span>
          ) : null}
          <span aria-hidden="true" className="bg-border ml-7 size-1.5 rounded-full" />
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label="Latest news" className="bg-surface border-b">
      <div className="flex items-stretch">
        <Link
          href="/news"
          className="bg-primary text-primary-foreground z-10 flex shrink-0 items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider sm:px-6"
        >
          <Megaphone className="size-4" aria-hidden="true" />
          Latest
        </Link>
        <div className="ticker relative flex min-w-0 flex-1 overflow-hidden py-2.5">
          {items.length > 0 ? (
            <div className="ticker-track flex w-max">
              {row(0)}
              {row(1)}
            </div>
          ) : (
            <p className="text-muted-foreground px-4 text-sm">
              News and notices from the lab will appear here.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
