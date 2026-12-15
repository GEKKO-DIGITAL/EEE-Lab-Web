import { DEFAULT_PAGE_SIZE } from "@eee/schemas";
import type { Metadata } from "next";

import { NewsCard } from "@/components/cards/news-card";
import { Container, PageHeader } from "@/components/shared/page-header";
import { NewsBrowser } from "@/features/news/components/news-browser";
import { listNews, listPinnedNews } from "@/features/news/news.repo";
import { PrerenderedQueryList } from "@/components/shared/prerendered-query-list";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "News & Notices",
  description:
    "Official announcements, notices, research highlights, and updates from the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/news",
});
export const revalidate = 3600;

export default async function NewsPage() {
  const [pinned, initialPage] = await Promise.all([
    listPinnedNews(null, 2).catch((err) => {
      console.error("[news] failed to load pinned posts", err);
      return [];
    }),
    listNews({ role: null, limit: DEFAULT_PAGE_SIZE }),
  ]);
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Updates"
        title="News & notices"
        description="Announcements, notices and stories from the department. Members see additional notices in their portal."
      />
      {pinned.length > 0 ? (
        <section aria-label="Pinned" className="grid gap-4 lg:grid-cols-2">
          {pinned.map((n) => (
            <NewsCard key={n.id} item={n} />
          ))}
        </section>
      ) : null}
      <PrerenderedQueryList>
        <NewsBrowser initialPage={initialPage} />
      </PrerenderedQueryList>
    </Container>
  );
}
