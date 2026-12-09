import "server-only";

import { COLLECTIONS, type SupervisorRequest } from "@eee/schemas";

import { getDb } from "@/lib/db";

async function col() {
  const db = await getDb();
  return { db, requests: db.collection<SupervisorRequest>(COLLECTIONS.supervisorRequests) };
}

export async function getSupervisorRequest(personId: string): Promise<SupervisorRequest | null> {
  const { requests } = await col();
  return requests.get(personId);
}

export async function listPendingSupervisorRequestPersonIds(): Promise<Set<string>> {
  const { requests } = await col();
  // Equality-only query: no composite index required (ordering is unnecessary for a Set).
  const rows = await requests.query({
    where: [["status", "==", "pending"]],
    limit: 500,
  });
  return new Set(rows.map((r) => r.personId));
}

/** Cheap aggregate for the People sidebar indicator. */
export async function countPendingSupervisorRequests(): Promise<number> {
  return (await listPendingSupervisorRequestPersonIds()).size;
}

export async function saveSupervisorRequest(req: SupervisorRequest): Promise<void> {
  const { requests } = await col();
  await requests.set(req.personId, req);
}

export async function updateSupervisorRequest(
  personId: string,
  data: Partial<SupervisorRequest>,
): Promise<void> {
  const { db, requests } = await col();
  await requests.update(personId, { ...data, updatedAt: db.now() });
}
