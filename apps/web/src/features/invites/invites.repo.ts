import "server-only";

import { createHash } from "node:crypto";

import { COLLECTIONS, type Invite } from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy } from "@/lib/db";

type InviteRow = Invite & { id: string };

/** Invites are stored under a hash of the token so a DB read never yields a usable link. */
export function inviteDocId(token: string) {
  return createHash("sha256").update(token).digest("base64url").slice(0, 32);
}

async function col() {
  const db = await getDb();
  return { db, invites: db.collection<InviteRow>(COLLECTIONS.invites) };
}

const strip = (row: InviteRow | null): Invite | null => {
  if (!row) return null;
  const { id: _id, ...rest } = row;
  return rest;
};

export async function saveInvite(invite: Invite) {
  const { invites } = await col();
  // Never persist the raw token; the hash is the key and `token` keeps only a short hint.
  await invites.set(inviteDocId(invite.token), {
    ...invite,
    id: inviteDocId(invite.token),
    token: invite.token.slice(0, 6) + "…",
  });
}

export async function getInviteByToken(token: string): Promise<Invite | null> {
  const { invites } = await col();
  return strip(await invites.get(inviteDocId(token)));
}

export async function getInviteById(id: string): Promise<Invite | null> {
  const { invites } = await col();
  return strip(await invites.get(id));
}

export async function updateInvite(id: string, data: Partial<Invite>) {
  const { invites } = await col();
  await invites.update(id, data);
}

const ORDER: OrderBy[] = [["createdAt", "desc"]];

export type InviteStatus = "open" | "used" | "revoked" | "expired";

export function inviteStatus(i: Invite, now = new Date().toISOString()): InviteStatus {
  if (i.revokedAt) return "revoked";
  if (i.usedAt) return "used";
  if (i.expiresAt < now) return "expired";
  return "open";
}

export async function listInvites(params: { limit: number; cursor?: string | null }) {
  const { invites } = await col();
  const rows = await invites.query(
    pageSpec({ where: [], orderBy: ORDER }, params.limit, params.cursor),
  );
  return toPage(rows, params.limit, ORDER, (r) => ({ ...r, status: inviteStatus(r) }));
}

export async function findOpenInviteForEmail(
  email: string,
): Promise<(Invite & { id: string }) | null> {
  const { invites } = await col();
  const rows = await invites.query({
    where: [["email", "==", email.toLowerCase()]],
    orderBy: ORDER,
    limit: 5,
  });
  return rows.find((r) => inviteStatus(r) === "open") ?? null;
}
