import { buildTextTokens, normalize } from "@eee/search";
import type {
  Paper,
  PaperInput,
  Event,
  EventInput,
  News,
  NewsInput,
  Project,
  ProjectInput,
  Opportunity,
  OpportunityInput,
  PersonRef,
} from "@eee/schemas";

import { newId, slugWithSuffix } from "@/lib/ids";

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

export function buildPaperDoc(
  input: PaperInput,
  ctx: {
    now: string;
    by: string | null;
    resolve: (personId: string) => PersonRef | null;
    existing?: Paper;
  },
): Paper {
  const authors = input.authors.map((a, i) => {
    const ref = a.personId ? ctx.resolve(a.personId) : null;
    return {
      personId: ref?.personId,
      slug: ref?.slug,
      name: ref?.name ?? a.name,
      order: i,
      external: !ref,
      corresponding: a.corresponding ?? false,
    };
  });
  const authorIds = authors.flatMap((a) => (a.personId ? [a.personId] : []));
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    title: input.title.trim(),
    titleLower: normalize(input.title),
    abstract: blank(input.abstract),
    year: input.year,
    venue: blank(input.venue),
    type: input.type,
    doi: blank(input.doi),
    externalUrl: blank(input.externalUrl),
    pdfPath: ctx.existing?.pdfPath ?? null,
    authors,
    authorIds,
    authorNames: authors.map((a) => a.name),
    researchAreaIds: input.researchAreaIds,
    tags: input.tags,
    status: ctx.existing?.status ?? "draft",
    featured: input.featured,
    citationCount: ctx.existing?.citationCount ?? null,
    publishedAt: ctx.existing?.publishedAt ?? null,
    searchTokens: buildTextTokens(input.title, [
      ...authors.map((a) => a.name),
      input.venue ?? "",
      ...input.tags,
    ]),
  };
}

export function buildEventDoc(
  input: EventInput,
  ctx: { now: string; by: string | null; organizers: PersonRef[]; existing?: Event },
): Event {
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    slug: ctx.existing?.slug ?? slugWithSuffix(input.title),
    title: input.title.trim(),
    summary: blank(input.summary),
    description: blank(input.description),
    type: input.type,
    startAt: input.startAt,
    endAt: input.endAt ?? null,
    location: blank(input.location),
    format: input.format ?? (input.isOnline ? "online" : "onsite"),
    isOnline: input.format ? input.format !== "onsite" : input.isOnline,
    coverPath: ctx.existing?.coverPath ?? null,
    galleryPaths: ctx.existing?.galleryPaths ?? [],
    status: ctx.existing?.status ?? "draft",
    registrationOpen: input.registrationOpen,
    registrationDeadline: input.registrationDeadline ?? null,
    capacity: input.capacity ?? null,
    registeredCount: ctx.existing?.registeredCount ?? 0,
    organizers: ctx.organizers,
    organizerIds: ctx.organizers.map((o) => o.personId),
    audience: input.audience,
    featured: input.featured,
    searchTokens: buildTextTokens(input.title, [input.location ?? "", input.type]),
  };
}

export function buildNewsDoc(
  input: NewsInput,
  ctx: { now: string; by: string | null; authorName: string | null; existing?: News },
): News {
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    slug: ctx.existing?.slug ?? slugWithSuffix(input.title),
    title: input.title.trim(),
    excerpt: blank(input.excerpt),
    body: input.body,
    kind: input.kind,
    coverPath: ctx.existing?.coverPath ?? null,
    audience: input.audience,
    pinned: input.pinned,
    status: ctx.existing?.status ?? "draft",
    publishedAt: ctx.existing?.publishedAt ?? null,
    authorName: ctx.existing?.authorName ?? ctx.authorName,
    searchTokens: buildTextTokens(input.title, [input.excerpt ?? "", input.kind]),
  };
}

export function buildProjectDoc(
  input: ProjectInput,
  ctx: {
    now: string;
    by: string | null;
    students: PersonRef[];
    supervisor: PersonRef | null;
    existing?: Project;
  },
): Project {
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    slug: ctx.existing?.slug ?? slugWithSuffix(input.title),
    title: input.title.trim(),
    abstract: blank(input.abstract),
    summary: blank(input.summary),
    type: input.type,
    year: input.year,
    students: ctx.students,
    studentIds: ctx.students.map((s) => s.personId),
    supervisor: ctx.supervisor,
    supervisorId: ctx.supervisor?.personId ?? null,
    researchAreaIds: input.researchAreaIds,
    tags: input.tags,
    repoUrl: blank(input.repoUrl),
    demoUrl: blank(input.demoUrl),
    reportPath: ctx.existing?.reportPath ?? null,
    coverPath: ctx.existing?.coverPath ?? null,
    status: ctx.existing?.status ?? "draft",
    submittedAt: ctx.existing?.submittedAt ?? null,
    reviewedAt: ctx.existing?.reviewedAt ?? null,
    reviewedBy: ctx.existing?.reviewedBy ?? null,
    reviewSummary: ctx.existing?.reviewSummary ?? null,
    featured: ctx.existing?.featured ?? false,
    searchTokens: buildTextTokens(input.title, [...ctx.students.map((s) => s.name), ...input.tags]),
  };
}

export function buildOpportunityDoc(
  input: OpportunityInput,
  ctx: { now: string; by: string | null; postedBy: PersonRef | null; existing?: Opportunity },
): Opportunity {
  return {
    id: ctx.existing?.id ?? newId(),
    tenantId: ctx.existing?.tenantId ?? "eee",
    createdAt: ctx.existing?.createdAt ?? ctx.now,
    updatedAt: ctx.now,
    createdBy: ctx.existing?.createdBy ?? ctx.by,
    title: input.title.trim(),
    organization: input.organization.trim(),
    kind: input.kind,
    location: blank(input.location),
    isRemote: input.isRemote,
    summary: blank(input.summary),
    description: input.description,
    applyUrl: blank(input.applyUrl),
    applyEmail: blank(input.applyEmail),
    deadline: input.deadline ?? null,
    postedBy: ctx.existing?.postedBy ?? ctx.postedBy,
    postedByUid: ctx.existing?.postedByUid ?? ctx.by,
    status: ctx.existing?.status ?? "review",
    applicantCount: ctx.existing?.applicantCount ?? 0,
    searchTokens: buildTextTokens(input.title, [
      input.organization,
      input.kind,
      input.location ?? "",
    ]),
  };
}
