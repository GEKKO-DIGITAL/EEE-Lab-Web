"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { MEMBER_ROLES } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import {
  deriveGraduationYearFromSignUp,
  personAdminInput,
  yearSchema,
  type Person,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { revokeAllSessions, syncClaims } from "@/features/auth/service";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import {
  getPersonById,
  getPersonByStudentId,
  linkPersonToUser,
  savePerson,
  updatePerson,
} from "@/features/people/people.repo";
import { clearProof } from "@/features/registrations/proof";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { buildPersonDoc } from "@/lib/domain/person";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";

const uidSchema = z.string().min(1).max(128);

const approveInput = z.object({
  uid: uidSchema,
  role: z.enum(MEMBER_ROLES),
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

function splitName(displayName: string) {
  const parts = displayName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1)! };
}

function resolveApprovalGraduationYear(
  user: Pick<User, "requestedGraduationYear" | "requestedStudentId" | "requestedBatch">,
  role: (typeof MEMBER_ROLES)[number],
  override?: number | null,
): number | null {
  if (role === "teacher") return null;
  if (override !== undefined) return override;
  return deriveGraduationYearFromSignUp({
    requestedRole: role,
    requestedStudentId: user.requestedStudentId,
    requestedBatch: user.requestedBatch,
    requestedGraduationYear: user.requestedGraduationYear,
  });
}

async function personFromRequest(
  user: User,
  role: (typeof MEMBER_ROLES)[number],
  graduationYear: number | null,
  now: string,
  by: string,
): Promise<Person> {
  const { firstName, lastName } = splitName(user.displayName);
  const input = personAdminInput.parse({
    type: role,
    firstName,
    lastName,
    studentId: role === "teacher" ? "" : (user.requestedStudentId ?? ""),
    batch: role === "teacher" ? "" : (user.requestedBatch ?? ""),
    graduationYear,
    publicEmail: role === "teacher" ? user.email : "",
    visibility: "public",
  });
  return buildPersonDoc(input, { now, by, researchAreaNames: [] });
}

export async function approveRegistrationAction(raw: unknown) {
  return safeAction("registrations.approve", async () => {
    const actor = await requirePermission("registrations:review");
    const input = approveInput.parse(raw);
    const user = await getUserByUid(input.uid);
    if (!user) throw new AppError("not-found", "Registration");
    if (user.status !== "pending") throw blocked("This request has already been handled.");
    const now = new Date().toISOString();
    const resolvedGraduationYear = resolveApprovalGraduationYear(
      user,
      input.role,
      input.graduationYear,
    );

    let personId: string | null = user.personId;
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
      await linkPersonToUser(person.id, user.uid);
      const shouldSetGradYear =
        input.role !== "teacher" &&
        resolvedGraduationYear !== null &&
        (person.graduationYear === null ||
          (input.graduationYear !== undefined && input.graduationYear !== person.graduationYear));
      if (shouldSetGradYear) {
        await updatePerson(person.id, { graduationYear: resolvedGraduationYear });
        await upsertSearchDoc(
          personToSearchDoc(
            { ...person, userUid: user.uid, graduationYear: resolvedGraduationYear },
            now,
          ),
        );
      }
      personId = person.id;
    } else if (input.link.mode === "create") {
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
      await savePerson(person);
      await upsertSearchDoc(personToSearchDoc(person, now));
      personId = person.id;
    }

    await updateUser(user.uid, {
      role: input.role,
      status: "active",
      personId,
      approvedAt: now,
      approvedBy: actor.uid,
      requestedRole: null,
      note: input.note?.trim() || user.note,
    });
    await clearProof(user);
    const updated = (await getUserByUid(user.uid))!;
    await syncClaims(updated);
    await writeAudit({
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
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.people);
    revalidateTag(CACHE_TAGS.stats);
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
    const user = await getUserByUid(uid);
    if (!user) throw new AppError("not-found", "Registration");
    if (user.status !== "pending") throw blocked("This request has already been handled.");
    await updateUser(uid, { status: "rejected", note: reason?.trim() || user.note });
    await clearProof(user);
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
    revalidatePath("/portal/admin");
    revalidatePath("/portal/admin/registrations");
  });
}
