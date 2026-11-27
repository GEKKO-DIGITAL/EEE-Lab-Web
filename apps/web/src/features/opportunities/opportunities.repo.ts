import "server-only";

import {
  COLLECTIONS,
  type Opportunity,
  type OpportunityApplication,
  type OpportunityKind,
  type OpportunityPublic,
  type OpportunityStatus,
  type Page,
} from "@eee/schemas";

import { getDb, inc, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

const ORDER: OrderBy[] = [["createdAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<Opportunity>(COLLECTIONS.opportunities);
}

export function toOpportunityPublic(o: Opportunity): OpportunityPublic {
  const { searchTokens: _s, tenantId: _t, createdBy: _c, postedByUid: _u, ...rest } = o;
  return rest;
}

export async function listOpportunities(params: {
  kind?: OpportunityKind | null;
  status?: OpportunityStatus | "all";
  postedByUid?: string | null;
  limit: number;
  cursor?: string | null;
}): Promise<Page<OpportunityPublic>> {
  const c = await col();
  const where: Where[] = [];
  const status = params.status ?? "published";
  if (status !== "all") where.push(["status", "==", status]);
  if (params.kind) where.push(["kind", "==", params.kind]);
  if (params.postedByUid) where.push(["postedByUid", "==", params.postedByUid]);
  const rows = await c.query(pageSpec({ where, orderBy: ORDER }, params.limit, params.cursor));
  return toPage(rows, params.limit, ORDER, toOpportunityPublic);
}

export async function getOpportunity(id: string) {
  return (await col()).get(id);
}
export async function saveOpportunity(o: Opportunity) {
  await (await col()).set(o.id, o);
}
export async function updateOpportunity(id: string, data: Partial<Opportunity>) {
  const db = await getDb();
  await (await col()).update(id, { ...data, updatedAt: db.now() });
}
export async function deleteOpportunity(id: string) {
  await (await col()).delete(id);
}

export async function getApplication(
  opportunityId: string,
  uid: string,
): Promise<OpportunityApplication | null> {
  const c = await col();
  const row = await c
    .sub<OpportunityApplication & { id: string }>(opportunityId, "applications")
    .get(uid);
  if (!row) return null;
  const { id: _id, ...rest } = row;
  return rest;
}

export async function applyToOpportunity(opportunityId: string, app: OpportunityApplication) {
  const db = await getDb();
  const opps = db.collection<Opportunity>(COLLECTIONS.opportunities);
  const apps = opps.sub<OpportunityApplication & { id: string }>(opportunityId, "applications");
  await db.transaction(async (tx) => {
    const existing = await tx.get(apps, app.uid);
    if (existing)
      throw (await import("@/lib/errors/app-error")).blocked(
        "You've already applied to this opportunity.",
      );
    tx.set(apps, app.uid, { ...app, id: app.uid });
    tx.update(opps, opportunityId, { applicantCount: inc(1) });
  });
}

export async function listApplications(
  opportunityId: string,
  limit = 200,
): Promise<OpportunityApplication[]> {
  const c = await col();
  const rows = await c
    .sub<OpportunityApplication & { id: string }>(opportunityId, "applications")
    .query({ orderBy: [["appliedAt", "desc"]], limit });
  return rows.map(({ id: _id, ...r }) => r);
}
