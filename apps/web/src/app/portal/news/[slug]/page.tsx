import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { NewsArticle } from "@/features/news/components/news-article";
import { audiencesFor, getNewsBySlug, toNewsPublic } from "@/features/news/news.repo";
import { requireMember } from "@/lib/auth/guards";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const n = await getNewsBySlug(slug);
  return { title: n?.title ?? "Notice" };
}

export default async function PortalNewsArticlePage({ params }: Props) {
  const user = await requireMember();
  const { slug } = await params;
  const raw = await getNewsBySlug(slug);
  if (!raw || raw.status !== "published" || !audiencesFor(user.role).includes(raw.audience))
    notFound();
  return (
    <NewsArticle
      item={await toNewsPublic(raw)}
      backHref="/portal/news"
      backLabel="News & notices"
      embedded
    />
  );
}
