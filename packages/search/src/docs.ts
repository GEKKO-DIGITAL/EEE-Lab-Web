import type {
  Achievement,
  Event,
  News,
  Opportunity,
  Paper,
  Person,
  Project,
  ResearchArea,
  SearchDoc,
} from "@eee/schemas";

import { buildPersonTokens, buildTextTokens } from "./tokenize";

/**
 * Projection of each entity into the unified `searchDocs` index.
 * Shared by the web app (writes on mutation) and Cloud Functions (repair/backfill).
 */
export function personToSearchDoc(p: Person, now: string): SearchDoc | null {
  if (p.visibility === "hidden") return null;
  const subtitle =
    p.type === "teacher"
      ? (p.designation ?? "Faculty")
      : p.type === "alumni"
        ? p.mentor
          ? ["Mentor", p.currentOrganization].filter(Boolean).join(" · ")
          : [p.batch ? `Batch ${p.batch}` : null, p.currentOrganization]
              .filter(Boolean)
              .join(" · ") || "Alumni"
        : [p.batch ? `Batch ${p.batch}` : null, "Student"].filter(Boolean).join(" · ");
  return {
    id: `person_${p.id}`,
    tenantId: p.tenantId,
    type: "person",
    refId: p.id,
    title: p.fullName,
    subtitle,
    href: `/people/${p.slug}`,
    visibility: p.visibility === "members" ? "members" : "public",
    rank: p.type === "teacher" ? 100 - Math.min(p.rank, 99) : 10 + p.paperCount,
    // Public search index excludes studentId and email to prevent unauthenticated ID prefix enumeration.
    tokens: buildPersonTokens({ firstName: p.firstName, lastName: p.lastName }),
    updatedAt: now,
  };
}

export function paperToSearchDoc(p: Paper, now: string): SearchDoc | null {
  if (p.status !== "published") return null;
  return {
    id: `paper_${p.id}`,
    tenantId: p.tenantId,
    type: "paper",
    refId: p.id,
    title: p.title,
    subtitle: [p.venue, String(p.year)].filter(Boolean).join(" · "),
    href: `/papers/${p.id}`,
    visibility: "public",
    rank: p.year - 1990 + (p.featured ? 50 : 0),
    tokens: p.searchTokens,
    updatedAt: now,
  };
}

export function eventToSearchDoc(e: Event, now: string): SearchDoc | null {
  if (e.status !== "published") return null;
  return {
    id: `event_${e.id}`,
    tenantId: e.tenantId,
    type: "event",
    refId: e.id,
    title: e.title,
    subtitle: new Date(e.startAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    href: `/events/${e.slug}`,
    visibility: e.audience === "public" ? "public" : "members",
    rank: 20,
    tokens: e.searchTokens,
    updatedAt: now,
  };
}

export function newsToSearchDoc(n: News, now: string): SearchDoc | null {
  if (n.status !== "published") return null;
  return {
    id: `news_${n.id}`,
    tenantId: n.tenantId,
    type: "news",
    refId: n.id,
    title: n.title,
    subtitle: n.kind,
    href: `/news/${n.slug}`,
    visibility: n.audience === "public" ? "public" : "members",
    rank: 15,
    tokens: n.searchTokens,
    updatedAt: now,
  };
}

export function projectToSearchDoc(p: Project, now: string): SearchDoc | null {
  if (p.status !== "published") return null;
  return {
    id: `project_${p.id}`,
    tenantId: p.tenantId,
    type: "project",
    refId: p.id,
    title: p.title,
    subtitle: `${p.type === "thesis" ? "Thesis" : "Project"} · ${p.year}`,
    href: `/projects/${p.slug}`,
    visibility: "public",
    rank: 12,
    tokens: p.searchTokens,
    updatedAt: now,
  };
}

export function researchAreaToSearchDoc(r: ResearchArea, now: string): SearchDoc | null {
  if (!r.active) return null;
  return {
    id: `research_${r.id}`,
    tenantId: r.tenantId,
    type: "research",
    refId: r.id,
    title: r.name,
    subtitle: "Research area",
    href: `/research/${r.slug}`,
    visibility: "public",
    rank: 60,
    tokens: buildTextTokens(r.name, [r.summary ?? ""]),
    updatedAt: now,
  };
}

export function opportunityToSearchDoc(o: Opportunity, now: string): SearchDoc | null {
  if (o.status !== "published") return null;
  return {
    id: `opportunity_${o.id}`,
    tenantId: o.tenantId,
    type: "opportunity",
    refId: o.id,
    title: o.title,
    subtitle: o.organization,
    href: `/portal/opportunities/${o.id}`,
    visibility: "members",
    rank: 8,
    tokens: o.searchTokens,
    updatedAt: now,
  };
}

export function achievementToSearchDoc(a: Achievement, now: string): SearchDoc | null {
  if (a.status !== "published") return null;
  return {
    id: `achievement_${a.id}`,
    tenantId: a.tenantId,
    type: "achievement",
    refId: a.id,
    title: a.title,
    subtitle: `${a.kind} · ${a.year}`,
    href: `/achievements#${a.id}`,
    visibility: "public",
    rank: 10,
    tokens: buildTextTokens(a.title, [a.awardedBy ?? "", ...a.recipients.map((r) => r.name)]),
    updatedAt: now,
  };
}
