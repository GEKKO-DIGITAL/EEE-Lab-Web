import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/shared/json-ld";
import { NewsArticle } from "@/features/news/components/news-article";
import { audiencesFor, getNewsBySlug, toNewsPublic } from "@/features/news/news.repo";
import { getViewer } from "@/lib/auth/session";
import { buildBreadcrumbJsonLd, buildNewsArticleJsonLd, seoImageUrl } from "@/lib/seo";

export const revalidate = 600;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const raw = await getNewsBySlug(slug);
  if (!raw || raw.status !== "published") notFound();
  if (raw.audience !== "public") return { title: "News", robots: { index: false, follow: false } };
  const n = await toNewsPublic(raw);
  const img = seoImageUrl(n.coverUrl);
  const canonical = `/news/${n.slug}`;
  return {
    title: n.title,
    description: n.excerpt ?? undefined,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title: n.title,
      description: n.excerpt ?? undefined,
      url: canonical,
      publishedTime: n.publishedAt ?? undefined,
      modifiedTime: n.updatedAt ?? undefined,
      ...(n.authorName ? { authors: [n.authorName] } : {}),
      ...(img ? { images: [{ url: img, alt: n.title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: n.title,
      description: n.excerpt ?? undefined,
      ...(img ? { images: [img] } : {}),
    },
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
  return (
    <>
      {raw.audience === "public" ? (
        <>
          <JsonLd data={buildNewsArticleJsonLd(item)} />
          <JsonLd
            data={buildBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "News & Notices", path: "/news" },
              { name: item.title, path: `/news/${item.slug}` },
            ])}
          />
        </>
      ) : null}
      <NewsArticle item={item} backHref="/news" backLabel="News & notices" />
    </>
  );
}
