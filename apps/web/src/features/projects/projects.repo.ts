import "server-only";

import {
  COLLECTIONS,
  type Page,
  type Project,
  type ProjectPublic,
  type ProjectStatus,
  type ProjectType,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

const ORDER: OrderBy[] = [
  ["year", "desc"],
  ["updatedAt", "desc"],
];
const ORDER_RECENT: OrderBy[] = [["updatedAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Project>(COLLECTIONS.projects);
}

export async function toProjectPublic(p: Project): Promise<ProjectPublic> {
  const {
    searchTokens: _s,
    tenantId: _t,
    createdBy: _c,
    reportPath: _r,
    reviewedBy: _rb,
    coverPath,
    ...rest
  } = p;
  return { ...rest, coverUrl: await resolveUrl(coverPath) };
}

export type ProjectsListParams = {
  type?: ProjectType | null;
  year?: number | null;
  researchAreaId?: string | null;
  status?: ProjectStatus | "all";
  studentId?: string | null;
  supervisorId?: string | null;
  limit: number;
  cursor?: string | null;
};

export async function listProjects(params: ProjectsListParams): Promise<Page<ProjectPublic>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  if (params.type) where.push(["type", "==", params.type]);
  if (params.year) where.push(["year", "==", params.year]);
  if (params.supervisorId) where.push(["supervisorId", "==", params.supervisorId]);
  if (params.studentId) where.push(["studentIds", "array-contains", params.studentId]);
  else if (params.researchAreaId)
    where.push(["researchAreaIds", "array-contains", params.researchAreaId]);
  const order = status === "published" ? ORDER : ORDER_RECENT;
  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, order);
  return { ...page, items: await Promise.all(page.items.map(toProjectPublic)) };
}

export async function listProjectsForStudent(personId: string): Promise<Project[]> {
  const c = await col();
  return c.query({
    where: [["studentIds", "array-contains", personId]],
    orderBy: ORDER_RECENT,
    limit: 50,
  });
}

export async function listProjectsForReview(
  supervisorId: string | null,
  limit = 50,
): Promise<Project[]> {
  const c = await col();
  const where: Where[] = [["status", "==", "submitted"]];
  if (supervisorId) where.push(["supervisorId", "==", supervisorId]);
  return c.query({ where, orderBy: [["submittedAt", "asc"]], limit });
}

export async function countReviewQueue(supervisorId: string | null): Promise<number> {
  const c = await col();
  const where: Where[] = [["status", "==", "submitted"]];
  if (supervisorId) where.push(["supervisorId", "==", supervisorId]);
  return c.count({ where });
}

export async function listFeaturedProjects(limit = 3): Promise<ProjectPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["featured", "==", true],
    ],
    orderBy: ORDER,
    limit,
  });
  return Promise.all(rows.map(toProjectPublic));
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
  return rows[0] ?? null;
}
export async function getProject(id: string): Promise<Project | null> {
  return (await col()).get(id);
}
export async function saveProject(p: Project) {
  await (await col()).set(p.id, p);
}
export async function updateProject(id: string, data: Partial<Project>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deleteProject(id: string) {
  await (await col()).delete(id);
}

type ReviewNote = {
  id: string;
  by: string;
  byName: string;
  at: string;
  text: string;
  decision: "approve" | "changes" | "reject" | "comment";
};

export async function addReviewNote(projectId: string, note: Omit<ReviewNote, "id">) {
  const c = await col();
  const id = `${Date.now()}`;
  await c.sub<ReviewNote>(projectId, "reviews").set(id, { ...note, id });
}
export async function listReviewNotes(projectId: string): Promise<ReviewNote[]> {
  const c = await col();
  return c.sub<ReviewNote>(projectId, "reviews").query({ orderBy: [["at", "asc"]], limit: 100 });
}
