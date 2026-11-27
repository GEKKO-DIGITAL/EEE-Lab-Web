import { COLLECTIONS, type AuditLog } from "@eee/schemas";
import { logger } from "firebase-functions";
import { customAlphabet } from "nanoid";

import { db, nowIso, TENANT } from "./admin";

const newId = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 16);
const RETENTION_DAYS = 365;

/**
 * Audit entries written by background jobs. Mirrors the web's `writeAudit`
 * (same shape, same retention) with a synthetic "system" actor so the
 * activity log shows what automation changed.
 */
export async function writeSystemAudit(input: {
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  diff?: Record<string, unknown> | null;
}) {
  try {
    const now = new Date();
    const entry: AuditLog = {
      id: newId(),
      tenantId: TENANT,
      actorUid: "system",
      actorName: "System",
      actorRole: "masteradmin",
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetLabel: input.targetLabel ?? null,
      diff: input.diff ?? null,
      ip: null,
      userAgent: "cloud-functions",
      at: now.toISOString(),
      expiresAt: new Date(now.getTime() + RETENTION_DAYS * 86_400_000).toISOString(),
    };
    const { id, ...data } = entry;
    await db().collection(COLLECTIONS.auditLogs).doc(id).set(data);
  } catch (e) {
    logger.error("[audit] system write failed", e);
  }
}

export { nowIso };
