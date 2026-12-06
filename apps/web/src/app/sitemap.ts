import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { listEvents } from "@/features/events/events.repo";
import { listAlbums } from "@/features/gallery/gallery.repo";
import { listNews } from "@/features/news/news.repo";
import { listPapers } from "@/features/papers/papers.repo";
import { listPeople } from "@/features/people/people.repo";
import { listProjects } from "@/features/projects/projects.repo";
import { listResearchAreas } from "@/features/research/research.repo";

export const revalidate = 3600;

const STATIC = [
  "",
  "/leadership",
  "/people/teachers",
  "/people/students",
  "/people/alumni",
  "/papers",
  "/events",
  "/news",
  "/research",
  "/projects",
  "/achievements",
  "/gallery",
  "/contact",
  "/search",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");
  const url = (p: string) => `${base}${p}`;

  const [areas, teachers, students, alumni, papers, events, news, projects, albums] =
    await Promise.all([
      listResearchAreas(),
      listPeople({ type: "teacher", limit: 200 }),
      listPeople({ type: "student", limit: 500 }),
      listPeople({ type: "alumni", limit: 500 }),
      listPapers({ limit: 500 }),
      Promise.all([
        listEvents({ scope: "upcoming", limit: 100 }),
        listEvents({ scope: "past", limit: 200 }),
      ]).then(([u, p]) => ({ items: [...u.items, ...p.items] })),
      listNews({ limit: 200, role: null }),
      listProjects({ limit: 300 }),
      listAlbums({ limit: 100 }),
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
    [...teachers.items, ...students.items, ...alumni.items].map((p) => ({
      path: `/people/${p.slug}`,
    })),
    0.5,
  );
  push(
    papers.items.map((p) => ({ path: `/papers/${p.id}`, lastModified: p.updatedAt })),
    0.5,
  );
  push(
    events.items.map((e) => ({ path: `/events/${e.slug}`, lastModified: e.updatedAt })),
    0.6,
  );
  push(
    news.items.map((n) => ({ path: `/news/${n.slug}`, lastModified: n.updatedAt })),
    0.6,
  );
  push(
    projects.items.map((p) => ({ path: `/projects/${p.slug}`, lastModified: p.updatedAt })),
    0.5,
  );
  push(
    albums.items.map((a) => ({ path: `/gallery/${a.slug}`, lastModified: a.updatedAt })),
    0.4,
  );
  return entries;
}
