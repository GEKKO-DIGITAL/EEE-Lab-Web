import "server-only";

import { queryTokens } from "@eee/search";
import {
  COLLECTIONS,
  type Page,
  type Paper,
  type PaperPublic,
  type PaperType,
  type PublishStatus,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

export type PapersListParams = {
  year?: number | null;
  type?: PaperType | null;
  researchAreaId?: string | null;
  authorId?: string | null;
  q?: string | null;
  limit: number;
  cursor?: string | null;
  /** Staff listing: include non-published. */
  status?: PublishStatus | "all";
  createdBy?: string | null;
};

const ORDER: OrderBy[] = [
  ["year", "desc"],
  ["createdAt", "desc"],
];
/** Admin "All" (no status equality) — single-field order avoids a missing year+createdAt composite. */
const ORDER_ALL: OrderBy[] = [["createdAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Paper>(COLLECTIONS.papers);
}

export function toPaperPublic(p: Paper): PaperPublic {
  const { searchTokens: _s, titleLower: _t, tenantId: _te, createdBy: _c, pdfPath, ...rest } = p;
  return { ...rest, hasPdf: !!pdfPath };
}

export async function listPapers(params: PapersListParams): Promise<Page<PaperPublic>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  if (params.year) where.push(["year", "==", params.year]);
  if (params.type) where.push(["type", "==", params.type]);
  if (params.createdBy) where.push(["createdBy", "==", params.createdBy]);
  const order = status === "all" ? ORDER_ALL : ORDER;

  // Only one array-contains per query: search > author > research area.
  if (params.q && params.q.trim()) {
    const { primary, fallback } = queryTokens(params.q);
    let rows = await c.query(
      pageSpec(
        { where: [...where, ["searchTokens", "array-contains", primary]], orderBy: order },
        params.limit,
        params.cursor,
      ),
    );
    if (rows.length === 0 && fallback && !params.cursor) {
      rows = await c.query(
        pageSpec(
          { where: [...where, ["searchTokens", "array-contains", fallback]], orderBy: order },
          params.limit,
          null,
        ),
      );
    }
    return toPage(rows, params.limit, order, toPaperPublic);
  }
  if (params.authorId) where.push(["authorIds", "array-contains", params.authorId]);
  else if (params.researchAreaId)
    where.push(["researchAreaIds", "array-contains", params.researchAreaId]);

  const rows = await c.query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  return toPage(rows, params.limit, order, toPaperPublic);
}

export async function getPaper(id: string): Promise<Paper | null> {
  return (await col()).get(id);
}

export async function listFeaturedPapers(limit = 4): Promise<PaperPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["featured", "==", true],
    ],
    orderBy: ORDER,
    limit,
  });
  return rows.map(toPaperPublic);
}

export async function listRecentPapers(limit = 6): Promise<PaperPublic[]> {
  const c = await col();
  const rows = await c.query({ where: [["status", "==", "published"]], orderBy: ORDER, limit });
  return rows.map(toPaperPublic);
}

export async function listPapersByAuthor(personId: string, limit = 50): Promise<PaperPublic[]> {
  const c = await col();
  const rows = await c.query({
    where: [
      ["status", "==", "published"],
      ["authorIds", "array-contains", personId],
    ],
    orderBy: ORDER,
    limit,
  });
  return rows.map(toPaperPublic);
}

/** Staff view: every paper a person co-authored, any status. */
export async function listPapersForAuthorAll(personId: string, limit = 100): Promise<Paper[]> {
  const c = await col();
  return c.query({ where: [["authorIds", "array-contains", personId]], orderBy: ORDER, limit });
}

/** Distinct years present among published papers (bounded scan, cached upstream). */
export async function listPaperYears(): Promise<number[]> {
  const c = await col();
  const rows = await c.query({
    where: [["status", "==", "published"]],
    orderBy: [["year", "desc"]],
    limit: 400,
  });
  return [...new Set(rows.map((r) => r.year))];
}

export async function savePaper(p: Paper) {
  await (await col()).set(p.id, p);
}
export async function updatePaper(id: string, data: Partial<Paper>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deletePaper(id: string) {
  await (await col()).delete(id);
}
