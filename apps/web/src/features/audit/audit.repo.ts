import "server-only";

import { COLLECTIONS, type AuditLog, type User } from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy, type Where } from "@/lib/db";
import { newId } from "@/lib/ids";

const RETENTION_DAYS = 365;
const ORDER: OrderBy[] = [["at", "desc"]];

export type AuditInput = {
  actor: Pick<User, "uid" | "displayName" | "role">;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  diff?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
};

/** Append-only. Never throws: an audit failure must not break the user action. */
export async function writeAudit(input: AuditInput) {
  try {
    const db = await getDb();
    const now = new Date();
    const entry: AuditLog = {
      id: newId(),
      tenantId: "eee",
      actorUid: input.actor.uid,
      actorName: input.actor.displayName,
      actorRole: input.actor.role,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      diff: input.diff ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      at: now.toISOString(),
      expiresAt: new Date(now.getTime() + RETENTION_DAYS * 86_400_000).toISOString(),
    };
    await db.collection<AuditLog>(COLLECTIONS.auditLogs).set(entry.id, entry);
  } catch (e) {
    console.error("[audit] write failed", e);
  }
}

export async function listAudit(params: {
  limit: number;
  cursor?: string | null;
  actorUid?: string;
  action?: string;
  actionPrefix?: string;
}) {
  const db = await getDb();
  const where: Where[] = [];
  if (params.actorUid) where.push(["actorUid", "==", params.actorUid]);
  if (params.action) where.push(["action", "==", params.action]);
  // Prefix match ("person.") needs the range field first in the order clause (Firestore rule).
  let order = ORDER;
  if (!params.action && params.actionPrefix) {
    where.push(
      ["action", ">=", params.actionPrefix],
      ["action", "<", `${params.actionPrefix}\uf8ff`],
    );
    order = [["action", "asc"], ...ORDER];
  }
  const rows = await db
    .collection<AuditLog>(COLLECTIONS.auditLogs)
    .query(pageSpec({ where, orderBy: order }, params.limit, params.cursor));
  return toPage(rows, params.limit, order);
}
