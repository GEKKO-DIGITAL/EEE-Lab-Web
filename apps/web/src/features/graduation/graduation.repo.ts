import "server-only";

import {
  COLLECTIONS,
  type GraduationRequest,
  type GraduationRequestStatus,
  type Page,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";

import type { GraduationListStatus } from "./params";
import { toAdminGraduationRow, type AdminGraduationRow } from "./presenters";

const REVIEWED_STATUSES: GraduationRequestStatus[] = ["approved", "rejected", "auto_completed"];

async function col() {
  const db = await getDb();
  return { db, requests: db.collection<GraduationRequest>(COLLECTIONS.graduationRequests) };
}

export async function getGraduationRequest(personId: string): Promise<GraduationRequest | null> {
  const { requests } = await col();
  return requests.get(personId);
}

export async function getGraduationRequestsByPersonIds(
  personIds: string[],
): Promise<Map<string, GraduationRequest>> {
  if (personIds.length === 0) return new Map();
  const { requests } = await col();
  const rows = await requests.getMany(personIds);
  return new Map(rows.map((r) => [r.personId, r]));
}

export async function listGraduationRequestsPage(params: {
  status: GraduationListStatus;
  limit: number;
  cursor?: string | null;
}): Promise<Page<AdminGraduationRow>> {
  const { requests } = await col();
  const where: Where[] =
    params.status === "reviewed"
      ? [["status", "in", REVIEWED_STATUSES]]
      : [["status", "==", params.status]];
  const orderBy: OrderBy[] = [["createdAt", params.status === "pending" ? "asc" : "desc"]];
  const rows = await requests.query(pageSpec({ where, orderBy }, params.limit, params.cursor));
  const page = toPage(rows, params.limit, orderBy);
  return { ...page, items: page.items.map(toAdminGraduationRow) };
}

export async function countPendingGraduationRequests(): Promise<number> {
  const { requests } = await col();
  return requests.count({ where: [["status", "==", "pending"]] });
}

export async function saveGraduationRequest(req: GraduationRequest): Promise<void> {
  const { requests } = await col();
  await requests.set(req.personId, req);
}

export async function updateGraduationRequest(
  personId: string,
  data: Partial<GraduationRequest>,
): Promise<void> {
  const { db, requests } = await col();
  await requests.update(personId, { ...data, updatedAt: db.now() });
}
