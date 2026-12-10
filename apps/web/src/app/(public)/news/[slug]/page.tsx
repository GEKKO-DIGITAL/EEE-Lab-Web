import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { NewsArticle } from "@/features/news/components/news-article";
import { audiencesFor, getNewsBySlug, toNewsPublic } from "@/features/news/news.repo";
import { getViewer } from "@/lib/auth/session";

export const revalidate = 600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const n = await getNewsBySlug(slug);
  if (!n || n.status !== "published") notFound();
  if (n.audience !== "public") return { title: "News", robots: { index: false } };
  return {
    title: n.title,
    description: n.excerpt ?? undefined,
    openGraph: { type: "article", publishedTime: n.publishedAt ?? undefined },
  };
}

export default async function NewsItemPage({ params }: Props) {
  const { slug } = await params;
  const raw = await getNewsBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  if (raw.audience !== "public") {
    const viewer = await getViewer();
    if (!audiencesFor(viewer?.role ?? null).includes(raw.audience)) notFound();
  }
  const item = await toNewsPublic(raw);
  return <NewsArticle item={item} backHref="/news" backLabel="News & notices" />;
}
