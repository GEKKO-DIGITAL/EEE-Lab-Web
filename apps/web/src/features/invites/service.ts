import "server-only";

import {
  COLLECTIONS,
  inviteInput,
  type Invite,
  type InviteInput,
  type Person,
  type User,
} from "@eee/schemas";

import { env } from "@/env";
import { writeAudit } from "@/features/audit/audit.repo";
import { getUserByEmail } from "@/features/auth/users.repo";
import { getPersonById } from "@/features/people/people.repo";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";
import { newToken } from "@/lib/ids";

import {
  getInviteByToken,
  inviteDocId,
  inviteStatus,
  saveInvite,
  updateInvite,
} from "./invites.repo";

const INVITE_TTL_DAYS = 7;

export function inviteUrl(token: string) {
  return `${env.NEXT_PUBLIC_SITE_URL}/invite/${token}`;
}

/**
 * Create an invite for staff roles. Returns the raw token exactly once; the
 * caller shows/sends the link. Admins can only invite roles below their own.
 */
export async function createInvite(
  actor: User,
  raw: InviteInput,
): Promise<{ invite: Invite; url: string }> {
  const input = inviteInput.parse(raw);
  const existing = await getUserByEmail(input.email);
  if (existing && existing.status === "active") {
    throw new AppError("conflict", "That person already has an active account", {
      fieldErrors: { email: "Already a member — change their role from Accounts instead." },
    });
  }
  if (input.personId) {
    const person = await getPersonById(input.personId);
    if (!person)
      throw new AppError("validation", "Unknown person", {
        fieldErrors: { personId: "No matching person record" },
      });
    // Never let an invite re-point a profile that already belongs to someone (incl. peer admins).
    if (person.userUid) {
      throw new AppError("conflict", "That profile is already linked to an account", {
        fieldErrors: { personId: "Already linked to an account — pick an unlinked profile." },
      });
    }
  }
  const db = await getDb();
  const now = new Date();
  const token = newToken(40);
  const invite: Invite = {
    token,
    tenantId: "eee",
    email: input.email.toLowerCase(),
    role: input.role,
    personId: input.personId ?? null,
    invitedBy: actor.uid,
    invitedByName: actor.displayName,
    note: input.note ? input.note : null,
    expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * 86_400_000).toISOString(),
    usedAt: null,
    usedByUid: null,
    revokedAt: null,
    createdAt: db.now(),
  };
  await saveInvite(invite);
  await writeAudit({
    actor,
    action: "invite.create",
    targetType: "invite",
    targetId: inviteDocId(token),
    targetLabel: `${invite.email} → ${invite.role}`,
  });
  return { invite, url: inviteUrl(token) };
}

export async function revokeInvite(actor: User, id: string) {
  const db = await getDb();
  await updateInvite(id, { revokedAt: db.now() });
  await writeAudit({
    actor,
    action: "invite.revoke",
    targetType: "invite",
    targetId: id,
    targetLabel: null,
  });
}

/** Public lookup for the accept page. Never returns the token. */
export async function previewInvite(token: string): Promise<{
  email: string;
  role: Invite["role"];
  invitedByName: string;
  personName: string | null;
  status: ReturnType<typeof inviteStatus>;
} | null> {
  const invite = await getInviteByToken(token);
  if (!invite) return null;
  const person = invite.personId ? await getPersonById(invite.personId) : null;
  return {
    email: invite.email,
    role: invite.role,
    invitedByName: invite.invitedByName,
    personName: person?.fullName ?? null,
    status: inviteStatus(invite),
  };
}

/**
 * Validates and consumes an invite for a given identity, atomically: the invite is marked
 * used and the linked profile (if any) is claimed in one transaction, so a link can be used
 * only once and can never take over a profile already linked to another account.
 */
export async function consumeInvite(
  token: string,
  email: string,
  uid: string,
  photoURL?: string | null,
): Promise<Invite> {
  const db = await getDb();
  const invites = db.collection<Invite & { id: string }>(COLLECTIONS.invites);
  const people = db.collection<Person>(COLLECTIONS.people);
  const id = inviteDocId(token);
  return db.transaction(async (tx) => {
    const row = await tx.get(invites, id);
    if (!row) throw new AppError("not-found", "Invite");
    const status = inviteStatus(row);
    if (status !== "open") throw new AppError("invite-invalid", `Invite is ${status}`);
    if (row.email !== email.toLowerCase()) throw new AppError("invite-email-mismatch");
    const now = db.now();
    if (row.personId) {
      const person = await tx.get(people, row.personId);
      if (!person) throw new AppError("invite-invalid", "The linked profile no longer exists");
      if (person.userUid && person.userUid !== uid) {
        throw new AppError("conflict", "That profile is already linked to another account");
      }
      tx.update(people, row.personId, {
        userUid: uid,
        updatedAt: now,
        // Match the dashboard avatar when the profile has no photo of its own yet.
        ...(!person.photoPath && photoURL ? { photoPath: photoURL } : {}),
      });
    }
    tx.update(invites, id, { usedAt: now, usedByUid: uid });
    const { id: _id, ...invite } = row;
    return { ...invite, token };
  });
}
