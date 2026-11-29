import "server-only";

import { COLLECTIONS, type GraduationRequest, type GraduationRequestStatus } from "@eee/schemas";

import { getDb } from "@/lib/db";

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

export async function listGraduationRequests(
  status?: GraduationRequestStatus,
  limit = 100,
): Promise<GraduationRequest[]> {
  const { requests } = await col();
  return requests.query({
    where: status ? [["status", "==", status]] : [],
    orderBy: [["createdAt", status === "pending" ? "asc" : "desc"]],
    limit,
  });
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
