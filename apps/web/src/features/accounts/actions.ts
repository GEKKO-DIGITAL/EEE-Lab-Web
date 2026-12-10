"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { assignableRoles, can, outranks, ROLE_LABEL, type Role } from "@eee/rbac";
import { getDhakaYear, isNotificationRole } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { revokeAllSessions, syncClaims } from "@/features/auth/service";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import { syncLinkedPersonForUserRole } from "@/features/graduation/transition";
import { emitDirectNotification } from "@/features/notifications/emit";
import {
  getPersonById,
  linkPersonToUser,
  unlinkPersonFromUser,
} from "@/features/people/people.repo";
import { recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { getRealtimeBus } from "@/lib/realtime/hub";

const uid = z.string().min(1).max(128);

async function loadTarget(actorUid: string, targetUid: string, actorRole: Role) {
  const user = await getUserByUid(targetUid);
  if (!user) throw new AppError("not-found", "Account");
  if (user.uid === actorUid)
    throw blocked("You can't change your own account here. Ask another administrator.");
  if (!outranks(actorRole, user.role))
    throw blocked(
      `Only someone above ${ROLE_LABEL[user.role].toLowerCase()} level can change this account.`,
    );
  return user;
}

export async function changeRoleAction(raw: unknown) {
  return safeAction("accounts.changeRole", async () => {
    const actor = await requirePermission("accounts:assign-member-role");
    const input = z.object({ uid, role: z.string() }).parse(raw);
    const allowed = assignableRoles(actor.role) as readonly string[];
    if (!allowed.includes(input.role)) throw blocked(`You can't assign the ${input.role} role.`);
    const role = input.role as Role;
    if (
      (role === "admin" && !can(actor.role, "accounts:grant-admin")) ||
      (role === "superadmin" && !can(actor.role, "accounts:grant-superadmin"))
    )
      throw new AppError("forbidden");
    const user = await loadTarget(actor.uid, input.uid, actor.role);
    if (user.role === role) return;
    if (role === "student" && user.personId) {
      const linked = await getPersonById(user.personId);
      const currentYear = getDhakaYear();
      if (
        linked &&
        (linked.type === "student" || linked.type === "alumni") &&
        linked.graduationYear !== null &&
        linked.graduationYear < currentYear
      ) {
        throw blocked(
          `Update ${linked.fullName}'s expected graduation year to ${currentYear} or later in People before switching them back to Student.`,
        );
      }
    }
    const now = new Date().toISOString();
    await updateUser(user.uid, {
      role,
      status: user.status === "pending" || user.status === "rejected" ? "active" : user.status,
      approvedAt: user.approvedAt ?? now,
      approvedBy: user.approvedBy ?? actor.uid,
      requestedRole: null,
    });
    const updated = (await getUserByUid(user.uid))!;
    await syncClaims(updated);
    await revokeAllSessions(user.uid, { skipSocketRevoke: true }); // force re-login so the new role takes effect everywhere
    if (isNotificationRole(role)) {
      await emitDirectNotification({
        recipientUid: user.uid,
        excludeUid: actor.uid,
        type: "account.role_changed",
        category: "account",
        title: "Account role updated",
        body: `Your portal role has been updated to ${ROLE_LABEL[role]}.`,
        href: "/portal",
        actorName: actor.displayName,
        dedupeKey: `account:role:${user.uid}:${role}:${now}`,
      });
    }
    getRealtimeBus().notifyRoleChanged(user.uid, role);
    const syncedPerson = await syncLinkedPersonForUserRole(updated, role, now);
    if (syncedPerson) {
      await recountPublicStatsIfMemory();
      revalidateTag(CACHE_TAGS.peopleStudents);
      revalidateTag(CACHE_TAGS.peopleAlumni);
      revalidateTag(CACHE_TAGS.peopleBatches);
      revalidatePath("/portal/admin/people");
      revalidatePath("/portal/admin/graduations");
    }
    await writeAudit({
      actor,
      action: "account.change-role",
      targetType: "user",
      targetId: user.uid,
      targetLabel: user.displayName,
      diff: { from: user.role, to: role },
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.stats);
    revalidatePath("/portal/admin/accounts");
  });
}

export async function setAccountStatusAction(raw: unknown) {
  return safeAction("accounts.setStatus", async () => {
    const actor = await requirePermission("accounts:suspend");
    const input = z
      .object({
        uid,
        status: z.enum(["active", "suspended"]),
        reason: z.string().trim().max(600).optional(),
      })
      .parse(raw);
    const user = await loadTarget(actor.uid, input.uid, actor.role);
    if (user.status === input.status) return;
    await updateUser(user.uid, { status: input.status, note: input.reason?.trim() || user.note });
    const updated = (await getUserByUid(user.uid))!;
    await syncClaims(updated);
    if (input.status === "suspended") {
      await revokeAllSessions(user.uid, { skipSocketRevoke: true });
      getRealtimeBus().revokeUserSockets(user.uid, "suspended");
    }
    await writeAudit({
      actor,
      action: input.status === "suspended" ? "account.suspend" : "account.reinstate",
      targetType: "user",
      targetId: user.uid,
      targetLabel: user.displayName,
      diff: { reason: input.reason ?? null },
      ...(await requestMeta()),
    });
    revalidatePath("/portal/admin/accounts");
  });
}

export async function revokeSessionsAction(raw: unknown) {
  return safeAction("accounts.revokeSessions", async () => {
    const actor = await requirePermission("accounts:revoke-sessions");
    const { uid: target } = z.object({ uid }).parse(raw);
    const user = await loadTarget(actor.uid, target, actor.role);
    await revokeAllSessions(user.uid);
    await writeAudit({
      actor,
      action: "account.revoke-sessions",
      targetType: "user",
      targetId: user.uid,
      targetLabel: user.displayName,
      ...(await requestMeta()),
    });
  });
}

export async function linkAccountPersonAction(raw: unknown) {
  return safeAction("accounts.linkPerson", async () => {
    const actor = await requirePermission("accounts:assign-member-role");
    const input = z.object({ uid, personId: z.string().min(1).nullable() }).parse(raw);
    const user = await loadTarget(actor.uid, input.uid, actor.role);
    if (user.role === "pending") throw blocked("Approve this account before linking a profile.");
    if (input.personId) {
      const person = await getPersonById(input.personId);
      if (!person) throw blocked("That profile no longer exists.");
      if (person.userUid && person.userUid !== user.uid)
        throw blocked(`${person.fullName} is already linked to another account.`);
      if (user.personId && user.personId !== person.id)
        await unlinkPersonFromUser(user.personId).catch(() => undefined);
      await linkPersonToUser(person.id, user.uid, user.photoURL);
    } else if (user.personId) {
      await unlinkPersonFromUser(user.personId).catch(() => undefined);
    }
    await updateUser(user.uid, { personId: input.personId });
    const updated = (await getUserByUid(user.uid))!;
    await syncClaims(updated);
    await writeAudit({
      actor,
      action: "account.link-person",
      targetType: "user",
      targetId: user.uid,
      targetLabel: user.displayName,
      diff: { from: user.personId, to: input.personId },
      ...(await requestMeta()),
    });
    if (input.personId) {
      const linked = await getPersonById(input.personId);
      if (linked) revalidateTag(entityTag.person(linked.slug));
    }
    revalidatePath("/portal/admin/accounts");
    revalidatePath("/portal/admin/people");
  });
}
