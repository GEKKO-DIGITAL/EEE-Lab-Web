import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Pin } from "lucide-react";

import type { NewsPublic } from "@eee/schemas";

import { Container } from "@/components/shared/page-header";
import { RichText } from "@/components/shared/rich-text";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";

const KIND_LABEL: Record<NewsPublic["kind"], string> = {
  news: "News",
  notice: "Notice",
  announcement: "Announcement",
  achievement: "Achievement",
};

export function NewsArticle({
  item,
  backHref,
  backLabel,
  embedded = false,
}: {
  item: NewsPublic;
  backHref: string;
  backLabel: string;
  embedded?: boolean;
}) {
  return (
    <Container
      size="md"
      className={
        embedded
          ? "mx-0 flex flex-col gap-8 px-0 sm:px-0 lg:px-0"
          : "flex flex-col gap-8 py-10 sm:py-14"
      }
    >
      <Link
        href={backHref}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> {backLabel}
      </Link>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline" className="num text-[10px] uppercase tracking-wider">
            {KIND_LABEL[item.kind]}
          </Badge>
          {item.audience !== "public" ? (
            <Badge variant="secondary" className="capitalize">
              {item.audience}
            </Badge>
          ) : null}
          <time dateTime={item.publishedAt ?? undefined} className="num text-muted-foreground">
            {formatDate(item.publishedAt)}
          </time>
          {item.pinned ? <Pin className="text-copper size-3.5" aria-label="Pinned" /> : null}
        </div>
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {item.title}
        </h1>
        {item.excerpt ? (
          <p className="text-muted-foreground text-pretty text-lg">{item.excerpt}</p>
        ) : null}
        {item.authorName ? (
          <p className="text-muted-foreground text-sm">By {item.authorName}</p>
        ) : null}
      </header>
      {item.coverUrl ? (
        <div className="bg-surface-2 w-full overflow-hidden rounded-2xl border">
          <Image
            src={item.coverUrl}
            alt=""
            width={1600}
            height={900}
            priority
            sizes="(max-width: 768px) 100vw, 768px"
            className="h-auto w-full object-contain"
          />
        </div>
      ) : null}
      <article>
        <RichText text={item.body} className="space-y-5 text-[16px] leading-relaxed" />
      </article>
    </Container>
  );
}
