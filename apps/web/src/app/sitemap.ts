import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { listNews } from "@/features/news/news.repo";
import { listPapers } from "@/features/papers/papers.repo";
import { listMentors, listPeople } from "@/features/people/people.repo";
import { listResearchAreas } from "@/features/research/research.repo";

export const revalidate = 3600;

const STATIC = [
  "",
  "/leadership",
  "/people/teachers",
  "/people/students",
  "/people/alumni",
  "/people/mentors",
  "/papers",
  "/news",
  "/research",
  "/contact",
  "/search",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");
  const url = (p: string) => `${base}${p}`;

  const [areas, teachers, students, alumni, mentors, papers, news] = await Promise.all([
    listResearchAreas(),
    listPeople({ type: "teacher", limit: 200 }),
    listPeople({ type: "student", limit: 500 }),
    listPeople({ type: "alumni", limit: 500 }),
    listMentors(500),
    listPapers({ limit: 500 }),
    listNews({ limit: 200, role: null }),
  ]);

  const entries: MetadataRoute.Sitemap = STATIC.map((p) => ({
    url: url(p),
    changeFrequency: p === "" ? "daily" : "weekly",
    priority: p === "" ? 1 : 0.7,
  }));
  const push = (paths: { path: string; lastModified?: string | null }[], priority: number) => {
    for (const e of paths)
      entries.push({
        url: url(e.path),
        lastModified: e.lastModified ? new Date(e.lastModified) : undefined,
        changeFrequency: "monthly",
        priority,
      });
  };
  push(
    areas.map((a) => ({ path: `/research/${a.slug}` })),
    0.7,
  );
  push(
    [...teachers.items, ...students.items, ...alumni.items, ...mentors].map((p) => ({
      path: `/people/${p.slug}`,
    })),
    0.5,
  );
  push(
    papers.items.map((p) => ({ path: `/papers/${p.id}`, lastModified: p.updatedAt })),
    0.5,
  );
  push(
    news.items.map((n) => ({ path: `/news/${n.slug}`, lastModified: n.updatedAt })),
    0.6,
  );
  return entries;
}
