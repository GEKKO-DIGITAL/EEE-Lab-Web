import "server-only";

import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import {
  blockIpInput,
  COLLECTIONS,
  type BlockedIp,
  type BlockIpInput,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";
import { fail } from "@/lib/errors/action-result";
import { extractClientIp, isEnvBlockedIp, normalizeIpAddress } from "@/lib/security/bot-guard";

const CACHE_TTL_MS = 30_000;

let cachedSet: { ips: Set<string>; expiresAt: number } | null = null;

export function invalidateIpBlocklistCache() {
  cachedSet = null;
}

export function ipBlockDocId(ip: string): string {
  return createHash("sha256").update(normalizeIpAddress(ip)).digest("hex").slice(0, 32);
}

async function loadActiveBlockedIps(): Promise<Set<string>> {
  const now = Date.now();
  if (cachedSet && cachedSet.expiresAt > now) {
    return cachedSet.ips;
  }
  try {
    const db = await getDb();
    const rows = await db
      .collection<BlockedIp>(COLLECTIONS.blockedIps)
      .query({ orderBy: [["createdAt", "desc"]], limit: 500 });
    const ips = new Set<string>();
    const nowIso = new Date(now).toISOString();
    for (const r of rows) {
      if (r.expiresAt && r.expiresAt <= nowIso) continue;
      const norm = normalizeIpAddress(r.ip);
      if (norm) ips.add(norm);
    }
    cachedSet = { ips, expiresAt: now + CACHE_TTL_MS };
    return ips;
  } catch (err) {
    // Do not take down the site on transient DB hiccups; static env blocklist still applies.
    console.error("[security] failed to read blockedIps", err);
    return cachedSet?.ips ?? new Set();
  }
}

/** True when the given IP is on the static env blocklist OR active in Firestore `blockedIps`. */
export async function isIpBlocked(rawIp: string | null | undefined): Promise<boolean> {
  const ip = normalizeIpAddress(rawIp);
  if (!ip || ip === "anonymous") return false;
  if (isEnvBlockedIp(ip)) return true;
  const set = await loadActiveBlockedIps();
  return set.has(ip);
}

/** Route-handler guard: returns a 403 JSON response when the caller's IP is blocked. */
export async function enforceIpBlocklist(req: NextRequest | Request): Promise<NextResponse | null> {
  const ip = extractClientIp(req.headers);
  if (await isIpBlocked(ip)) {
    return NextResponse.json(fail("forbidden"), {
      status: 403,
      headers: { "cache-control": "no-store" },
    });
  }
  return null;
}

/**
 * Server-action guard reading the current request's headers. Outside a request scope
 * (scripts, unit tests) there is no caller IP, so it does nothing.
 */
export async function assertRequestIpAllowed(): Promise<void> {
  let ip: string;
  try {
    const { headers } = await import("next/headers");
    ip = extractClientIp(await headers());
  } catch {
    return;
  }
  await assertIpNotBlocked(ip);
}

/** Server-action guard: throws 403 if the caller's IP is blocked. */
export async function assertIpNotBlocked(ip: string | null | undefined): Promise<void> {
  if (await isIpBlocked(ip)) {
    throw new AppError("forbidden", "Access denied from this network address");
  }
}

export async function listBlockedIps(): Promise<BlockedIp[]> {
  const db = await getDb();
  const rows = await db
    .collection<BlockedIp>(COLLECTIONS.blockedIps)
    .query({ orderBy: [["createdAt", "desc"]], limit: 500 });
  const nowIso = new Date().toISOString();
  return rows.filter((r) => !r.expiresAt || r.expiresAt > nowIso);
}

export async function blockIpAddress(actor: User, raw: BlockIpInput): Promise<BlockedIp> {
  const parsed = blockIpInput.parse(raw);
  const ip = normalizeIpAddress(parsed.ip);
  const id = ipBlockDocId(ip);
  const now = new Date();
  const doc: BlockedIp = {
    id,
    ip,
    reason: parsed.reason,
    blockedBy: actor.uid,
    blockedByName: actor.displayName,
    createdAt: now.toISOString(),
    expiresAt:
      parsed.expiresInHours && parsed.expiresInHours > 0
        ? new Date(now.getTime() + parsed.expiresInHours * 3_600_000).toISOString()
        : null,
  };
  const db = await getDb();
  await db.collection<BlockedIp>(COLLECTIONS.blockedIps).set(id, doc);
  invalidateIpBlocklistCache();
  await writeAudit({
    actor,
    action: "security.ip.block",
    targetType: "blockedIp",
    targetId: id,
    targetLabel: `${ip} (${parsed.reason})`,
  });
  return doc;
}

export async function unblockIpAddress(actor: User, id: string): Promise<void> {
  const db = await getDb();
  const col = db.collection<BlockedIp>(COLLECTIONS.blockedIps);
  const existing = await col.get(id);
  if (!existing) throw new AppError("not-found", "Blocked IP");
  await col.delete(id);
  invalidateIpBlocklistCache();
  await writeAudit({
    actor,
    action: "security.ip.unblock",
    targetType: "blockedIp",
    targetId: id,
    targetLabel: existing.ip,
  });
}
