"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { ENABLED_MEMBER_ROLES } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  deriveGraduationYearFromSignUp,
  getDhakaYear,
  personAdminInput,
  yearSchema,
  type Person,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { revokeAllSessions, syncClaims } from "@/features/auth/service";
import { getUserByUid } from "@/features/auth/users.repo";
import { emitDirectNotification } from "@/features/notifications/emit";
import { getPersonById, getPersonByStudentId } from "@/features/people/people.repo";
import { dropProofFile } from "@/features/registrations/proof";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { buildPersonDoc } from "@/lib/domain/person";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

const uidSchema = z.string().min(1).max(128);

const approveInput = z.object({
  uid: uidSchema,
  // Product roles only; teacher stays in MEMBER_ROLES types but is not assignable here.
  role: z.enum(ENABLED_MEMBER_ROLES),
  /** Optional reviewer override for Expected Graduation Year / Graduation Year. */
  graduationYear: yearSchema.nullable().optional(),
  /** Link to an existing directory profile, or create one from the request. */
  link: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("existing"), personId: z.string().min(1) }),
    z.object({ mode: z.literal("create") }),
    z.object({ mode: z.literal("none") }),
  ]),
  note: z.string().trim().max(600).optional(),
});
export type ApproveRegistrationInput = z.infer<typeof approveInput>;

const ALREADY_HANDLED = "This request has already been handled.";

function splitName(displayName: string) {
  const parts = displayName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1)! };
}

function resolveApprovalGraduationYear(
  user: Pick<
    User,
    "requestedRole" | "requestedGraduationYear" | "requestedStudentId" | "requestedBatch"
  >,
  role: (typeof ENABLED_MEMBER_ROLES)[number],
  override?: number | null,
): number | null {
  // if (role === "teacher") return null;
  if (override !== undefined) return override;
  if (role === user.requestedRole && user.requestedGraduationYear !== null) {
    return user.requestedGraduationYear;
  }
  return deriveGraduationYearFromSignUp({
    requestedRole: role,
    requestedStudentId: user.requestedStudentId,
    requestedBatch: user.requestedBatch,
  });
}

function assertStudentApprovalYearNotPast(graduationYear: number | null, currentYear: number) {
  if (graduationYear !== null && graduationYear < currentYear) {
    const message = `Expected graduation year (${graduationYear}) is in the past. Set it to ${currentYear} or later, or approve this account as Alumni.`;
    throw new AppError("validation", "Past graduation year for student approval", {
      fieldErrors: { graduationYear: message },
      userMessage: message,
    });
  }
}

async function personFromRequest(
  user: User,
  role: (typeof ENABLED_MEMBER_ROLES)[number],
  graduationYear: number | null,
  now: string,
  by: string,
): Promise<Person> {
  const { firstName, lastName } = splitName(user.displayName);
  const input = personAdminInput.parse({
    type: role,
    firstName,
    lastName,
    studentId: user.requestedStudentId ?? "",
    batch: user.requestedBatch ?? "",
    graduationYear,
    publicEmail: "",
    visibility: "public",
  });
  return buildPersonDoc(input, { now, by, researchAreaNames: [] });
}

/** What the approval will write to `people`, decided before the transaction opens. */
type ProfilePlan =
  | { kind: "none" }
  | { kind: "create"; person: Person }
  | { kind: "existing"; personId: string; patch: Partial<Person>; person: Person };

export async function approveRegistrationAction(raw: unknown) {
  return safeAction("registrations.approve", async () => {
    const actor = await requirePermission("registrations:review");
    const input = approveInput.parse(raw);
    const user = await getUserByUid(input.uid);
    if (!user) throw new AppError("not-found", "Registration");
    if (user.status !== "pending") throw blocked(ALREADY_HANDLED);
    const now = new Date().toISOString();
    const currentYear = getDhakaYear();
    const resolvedGraduationYear = resolveApprovalGraduationYear(
      user,
      input.role,
      input.graduationYear,
    );

    let plan: ProfilePlan = { kind: "none" };
    if (input.link.mode === "existing") {
      const person = await getPersonById(input.link.personId);
      if (!person)
        throw new AppError("validation", undefined, {
          fieldErrors: { personId: "That profile no longer exists." },
        });
      if (person.userUid && person.userUid !== user.uid)
        throw blocked(
          "That profile is already linked to another account. Pick a different one or create a new profile.",
        );
      const shouldSetGradYear =
        resolvedGraduationYear !== null &&
        (person.graduationYear === null ||
          (input.graduationYear !== undefined && input.graduationYear !== person.graduationYear));
      const effectiveGradYear = shouldSetGradYear ? resolvedGraduationYear : person.graduationYear;
      if (input.role === "student") {
        assertStudentApprovalYearNotPast(effectiveGradYear, currentYear);
      }
      const shouldSyncType =
        (input.role === "student" || input.role === "alumni") &&
        (person.type === "student" || person.type === "alumni") &&
        person.type !== input.role;
      const patch: Partial<Person> = { userUid: user.uid };
      if (shouldSetGradYear) patch.graduationYear = resolvedGraduationYear;
      if (shouldSyncType) patch.type = input.role;
      if (!person.photoPath && user.photoURL) patch.photoPath = user.photoURL;
      plan = { kind: "existing", personId: person.id, patch, person };
    } else if (input.link.mode === "create") {
      if (input.role === "student") {
        assertStudentApprovalYearNotPast(resolvedGraduationYear, currentYear);
      }
      const person = await personFromRequest(
        user,
        input.role,
        resolvedGraduationYear,
        now,
        actor.uid,
      );
      if (person.studentIdNorm) {
        const clash = await getPersonByStudentId(person.studentIdNorm);
        if (clash)
          throw blocked(
            `Student ID ${person.studentId} already belongs to ${clash.fullName}. Link that profile instead.`,
          );
      }
      person.userUid = user.uid;
      if (!person.photoPath && user.photoURL) person.photoPath = user.photoURL;
      plan = { kind: "create", person };
    }

    // Single atomic flip: the account leaves `pending`, the profile is written and the
    // proof reference is cleared together, so a double click, a concurrent decline or a
    // proof re-upload can never leave half of this applied.
    const db = await getDb();
    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    const people = db.collection<Person>(COLLECTIONS.people);
    const { personId, proofPath } = await db.transaction(async (tx) => {
      const fresh = await tx.get(users, input.uid);
      if (!fresh) throw new AppError("not-found", "Registration");
      if (fresh.status !== "pending") throw blocked(ALREADY_HANDLED);

      let linkedId: string | null = fresh.personId;
      if (plan.kind === "existing") {
        const live = await tx.get(people, plan.personId);
        if (!live)
          throw new AppError("validation", undefined, {
            fieldErrors: { personId: "That profile no longer exists." },
          });
        if (live.userUid && live.userUid !== fresh.uid)
          throw blocked(
            "That profile is already linked to another account. Pick a different one or create a new profile.",
          );
        tx.update(people, plan.personId, { ...plan.patch, updatedAt: now });
        linkedId = plan.personId;
      } else if (plan.kind === "create") {
        tx.set(people, plan.person.id, plan.person);
        linkedId = plan.person.id;
      }

      tx.update(users, fresh.uid, {
        role: input.role,
        status: "active",
        personId: linkedId,
        approvedAt: now,
        approvedBy: actor.uid,
        requestedRole: null,
        note: input.note?.trim() || fresh.note,
        proof: null,
        updatedAt: now,
      });
      return { personId: linkedId, proofPath: fresh.proof?.path ?? null };
    });

    const updated = (await getUserByUid(user.uid))!;
    const meta = await requestMeta();
    await Promise.all([
      dropProofFile(proofPath),
      plan.kind === "create"
        ? upsertSearchDoc(personToSearchDoc(plan.person, now))
        : plan.kind === "existing"
          ? upsertSearchDoc(
              personToSearchDoc(
                { ...plan.person, ...plan.patch, userUid: user.uid, updatedAt: now },
                now,
              ),
            )
          : Promise.resolve(),
      plan.kind === "create" || (plan.kind === "existing" && plan.patch.type)
        ? recountPublicStatsIfMemory()
        : Promise.resolve(),
      syncClaims(updated),
      emitDirectNotification({
        recipientUid: updated.uid,
        excludeUid: actor.uid,
        type: "account.approved",
        category: "account",
        title: "Registration approved",
        body: `Welcome to the EEE portal! Your account is now active as ${input.role}.`,
        href: "/portal",
        actorName: actor.displayName,
        dedupeKey: `registration:approve:${updated.uid}`,
      }),
      writeAudit({
        actor,
        action: "registration.approve",
        targetType: "user",
        targetId: user.uid,
        targetLabel: user.displayName,
        diff: {
          role: input.role,
          personId,
          link: input.link.mode,
          graduationYear: resolvedGraduationYear,
        },
        ...meta,
      }),
    ]);
    revalidateTag(CACHE_TAGS.people);
    revalidateTag(CACHE_TAGS.stats);
    revalidateTag(CACHE_TAGS.badges);
    revalidatePath("/portal/admin");
    revalidatePath("/portal/admin/registrations");
    revalidatePath("/portal/admin/accounts");
    return { uid: user.uid, personId };
  });
}

export async function rejectRegistrationAction(raw: unknown) {
  return safeAction("registrations.reject", async () => {
    const actor = await requirePermission("registrations:review");
    const { uid, reason } = z
      .object({ uid: uidSchema, reason: z.string().trim().max(600).optional() })
      .parse(raw);

    const db = await getDb();
    const users = db.collection<User & { id: string }>(COLLECTIONS.users);
    const now = db.now();
    const { user, proofPath } = await db.transaction(async (tx) => {
      const fresh = await tx.get(users, uid);
      if (!fresh) throw new AppError("not-found", "Registration");
      if (fresh.status !== "pending") throw blocked(ALREADY_HANDLED);
      tx.update(users, uid, {
        status: "rejected",
        note: reason?.trim() || fresh.note,
        proof: null,
        updatedAt: now,
      });
      return { user: fresh, proofPath: fresh.proof?.path ?? null };
    });

    await dropProofFile(proofPath);
    await revokeAllSessions(uid);
    await writeAudit({
      actor,
      action: "registration.reject",
      targetType: "user",
      targetId: uid,
      targetLabel: user.displayName,
      diff: { reason: reason ?? null },
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.badges);
    revalidatePath("/portal/admin");
    revalidatePath("/portal/admin/registrations");
  });
}
