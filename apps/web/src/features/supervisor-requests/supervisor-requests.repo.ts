import "server-only";

import { COLLECTIONS, type SupervisorRequest } from "@eee/schemas";

import { CACHE_TAGS, CACHE_TTL, cachedRead } from "@/lib/cache";
import { getDb } from "@/lib/db";

async function col() {
  const db = await getDb();
  return { db, requests: db.collection<SupervisorRequest>(COLLECTIONS.supervisorRequests) };
}

export async function getSupervisorRequest(personId: string): Promise<SupervisorRequest | null> {
  const { requests } = await col();
  return requests.get(personId);
}

const listPendingSupervisorRequestPersonIdsCached = cachedRead(
  ["supervisor-requests-pending-ids"],
  async (): Promise<string[]> => {
    const { requests } = await col();
    // Equality-only query: no composite index required (ordering is unnecessary for a Set).
    const rows = await requests.query({
      where: [["status", "==", "pending"]],
      limit: 500,
    });
    return rows.map((r) => r.personId);
  },
  { tags: [CACHE_TAGS.badges], revalidate: CACHE_TTL.badges },
);

export async function listPendingSupervisorRequestPersonIds(): Promise<Set<string>> {
  return new Set(await listPendingSupervisorRequestPersonIdsCached());
}

/** Cheap aggregate for the People sidebar indicator. */
export async function countPendingSupervisorRequests(): Promise<number> {
  return (await listPendingSupervisorRequestPersonIds()).size;
}

/** Recent pending supervisor requests for staff review surfaces. */
export async function listPendingSupervisorRequests(limit = 50): Promise<SupervisorRequest[]> {
  const { requests } = await col();
  // Equality-only query (no composite index). Sort newest-last in memory.
  const rows = await requests.query({
    where: [["status", "==", "pending"]],
    limit: Math.max(limit, 100),
  });
  return rows
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit);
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
