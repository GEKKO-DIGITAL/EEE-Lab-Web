"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { homeFor } from "@eee/rbac";
import { inviteInput, type User } from "@eee/schemas";

import { isDemoAuth } from "@/env";
import { syncClaims } from "@/features/auth/service";
import { getUserByEmail, upsertUser } from "@/features/auth/users.repo";
import { requirePermission } from "@/lib/auth/guards";
import { issueSessionCookie } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId } from "@/lib/ids";

import { getInviteByToken } from "./invites.repo";
import { createInvite, revokeInvite } from "./service";

export async function createInviteAction(input: unknown) {
  return safeAction("invites.create", async () => {
    const actor = await requirePermission("invites:create");
    const parsed = inviteInput.parse(input);
    // Nobody can invite at or above their own level.
    const { atLeast } = await import("@eee/rbac");
    if (atLeast(parsed.role, actor.role))
      throw new AppError("forbidden", "Cannot invite at or above your own role");
    const { url, invite } = await createInvite(actor, parsed);
    revalidatePath("/portal/admin/invites");
    return { url, email: invite.email, role: invite.role, expiresAt: invite.expiresAt };
  });
}

export async function revokeInviteAction(id: string) {
  return safeAction("invites.revoke", async () => {
    const actor = await requirePermission("invites:create");
    await revokeInvite(actor, z.string().min(8).parse(id));
    revalidatePath("/portal/admin/invites");
  });
}

/**
 * Demo-only: accept an invite without Firebase by creating a fixture-style user.
 * Hard-disabled outside AUTH_MODE=demo.
 */
export async function acceptInviteDemoAction(input: { token: string; displayName: string }) {
  return safeAction("invites.acceptDemo", async () => {
    if (!isDemoAuth) throw new AppError("forbidden");
    const { token, displayName } = z
      .object({ token: z.string().min(16), displayName: z.string().trim().min(2).max(120) })
      .parse(input);
    const invite = await getInviteByToken(token);
    if (!invite) throw new AppError("invite-invalid");
    const db = await getDb();
    const now = db.now();
    const existing = await getUserByEmail(invite.email);
    const base: User = existing ?? {
      uid: `inv-${newId()}`,
      tenantId: "eee",
      email: invite.email,
      emailVerified: true,
      displayName,
      photoURL: null,
      role: "pending",
      status: "pending",
      personId: null,
      providers: ["password"],
      requestedRole: null,
      requestedStudentId: null,
      requestedBatch: null,
      requestedGraduationYear: null,
      note: null,
      proof: null,
      sessionVersion: 0,
      lastLoginAt: now,
      approvedAt: null,
      approvedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    const { consumeInvite } = await import("./service");
    const used = await consumeInvite(token, base.email, base.uid);
    const user: User = {
      ...base,
      displayName,
      role: used.role,
      status: "active",
      personId: used.personId ?? base.personId,
      approvedAt: now,
      approvedBy: used.invitedBy,
      updatedAt: now,
    };
    await upsertUser(user);
    await syncClaims(user);
    await issueSessionCookie(user);
    return { redirectTo: homeFor(user.role) };
  });
}
