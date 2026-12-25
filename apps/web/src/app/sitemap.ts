import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { listEvents } from "@/features/events/events.repo";
import { listAlbums } from "@/features/gallery/gallery.repo";
import { listNews } from "@/features/news/news.repo";
import { listPapers } from "@/features/papers/papers.repo";
import { listLeadership, listMentors, listPeople } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";

export const revalidate = 3600;

const STATIC: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/leadership/advisory-board", changeFrequency: "weekly", priority: 0.9 },
  { path: "/leadership/board-of-directors", changeFrequency: "weekly", priority: 0.9 },
  { path: "/research", changeFrequency: "weekly", priority: 0.9 },
  { path: "/resources", changeFrequency: "weekly", priority: 0.85 },
  { path: "/papers", changeFrequency: "daily", priority: 0.9 },
  { path: "/people/teachers", changeFrequency: "weekly", priority: 0.8 },
  { path: "/people/mentors", changeFrequency: "weekly", priority: 0.8 },
  { path: "/people/alumni", changeFrequency: "weekly", priority: 0.8 },
  { path: "/people/students", changeFrequency: "weekly", priority: 0.8 },
  { path: "/achievements", changeFrequency: "weekly", priority: 0.8 },
  { path: "/events", changeFrequency: "daily", priority: 0.8 },
  { path: "/news", changeFrequency: "daily", priority: 0.8 },
  { path: "/gallery", changeFrequency: "weekly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");
  const url = (p: string) => `${base}${p}`;
  const emptyPage = { items: [], nextCursor: null, hasMore: false };

  const [
    areas,
    advisory,
    teachers,
    students,
    alumni,
    mentors,
    papers,
    news,
    upcomingEvents,
    pastEvents,
    albums,
  ] = await Promise.all([
    listResearchAreas().catch(() => []),
    listLeadership("advisory").catch(() => []),
    listPeople({ type: "teacher", limit: 200 }).catch(() => emptyPage),
    listPeople({ type: "student", limit: 500 }).catch(() => emptyPage),
    listPeople({ type: "alumni", limit: 500 }).catch(() => emptyPage),
    listMentors(500).catch(() => []),
    listPapers({ limit: 500, mrslOnly: true }).catch(() => emptyPage),
    listNews({ limit: 200, role: null }).catch(() => emptyPage),
    listEvents({ scope: "upcoming", limit: 100 }).catch(() => emptyPage),
    listEvents({ scope: "past", limit: 100 }).catch(() => emptyPage),
    listAlbums({ limit: 100 }).catch(() => emptyPage),
  ]);

  const entries: MetadataRoute.Sitemap = STATIC.map((s) => ({
    url: url(s.path),
    changeFrequency: s.changeFrequency,
    priority: s.priority,
  }));

  const seen = new Set<string>(entries.map((e) => e.url));
  const push = (
    paths: { path: string; lastModified?: string | null }[],
    priority: number,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] = "monthly",
  ) => {
    for (const e of paths) {
      const full = url(e.path);
      if (seen.has(full)) continue;
      seen.add(full);
      entries.push({
        url: full,
        lastModified: e.lastModified ? new Date(e.lastModified) : undefined,
        changeFrequency,
        priority,
      });
    }
  };

  push(
    areas.map((a) => ({ path: `/research/${a.slug}` })),
    0.8,
    "monthly",
  );
  push(
    [...advisory, ...teachers.items].map((p) => ({ path: `/people/${p.slug}` })),
    0.75,
    "monthly",
  );
  push(
    [...students.items, ...alumni.items, ...mentors].map((p) => ({ path: `/people/${p.slug}` })),
    0.6,
    "monthly",
  );
  push(
    papers.items.map((p) => ({ path: `/papers/${p.id}`, lastModified: p.updatedAt })),
    0.7,
    "monthly",
  );
  push(
    news.items.map((n) => ({ path: `/news/${n.slug}`, lastModified: n.updatedAt })),
    0.7,
    "weekly",
  );
  push(
    [...upcomingEvents.items, ...pastEvents.items]
      .filter((ev) => ev.audience === "public")
      .map((ev) => ({ path: `/events/${ev.slug}`, lastModified: ev.updatedAt })),
    0.7,
    "weekly",
  );
  push(
    albums.items.map((al) => ({ path: `/gallery/${al.slug}`, lastModified: al.updatedAt })),
    0.6,
    "monthly",
  );

  return entries;
}
