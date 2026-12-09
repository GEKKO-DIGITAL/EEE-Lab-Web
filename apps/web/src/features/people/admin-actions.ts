"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import type { Role } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import { getDhakaYear, personAdminInput, personPrivateContactSchema } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import {
  closePendingGraduationRequest,
  syncLinkedRoleForPersonType,
} from "@/features/graduation/transition";
import { fanOutPersonRename } from "@/features/people/fanout";
import {
  deletePerson,
  getPersonById,
  getPersonByStudentId,
  getPrivateContact,
  savePerson,
  setPrivateContact,
} from "@/features/people/people.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { canManageLinkedPerson } from "@/lib/auth/admin-profile-guard";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { buildPersonDoc } from "@/lib/domain/person";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { dropMediaObject, withCoverUpdate } from "@/lib/media/commit";

const saveInput = z.object({ id: z.string().min(1).optional(), data: personAdminInput });
/** Auth gate first — full body validation runs only after peer-admin checks. */
const saveAuthInput = z.object({ id: z.string().min(1).optional(), data: z.unknown() });

async function assertCanManagePerson(
  actor: { uid: string; role: Role },
  person: { userUid: string | null },
) {
  if (!person.userUid || person.userUid === actor.uid) return;
  const owner = await getUserByUid(person.userUid);
  if (!canManageLinkedPerson(actor, owner)) {
    throw new AppError("forbidden", undefined, {
      userMessage: "Another administrator's profile can only be changed by its owner.",
    });
  }
}

function invalidate(slug?: string) {
  revalidateTag(CACHE_TAGS.people);
  revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/");
  revalidatePath("/portal/profile");
  revalidatePath("/portal/admin/people");
  revalidatePath("/leadership");
  if (slug) revalidatePath(`/people/${slug}`);
}

export async function savePersonAction(raw: unknown) {
  return safeAction("people.save", async () => {
    const gate = saveAuthInput.parse(raw);
    const actor = await requirePermission(gate.id ? "people:edit" : "people:create");
    const existing = gate.id ? await getPersonById(gate.id) : undefined;
    if (gate.id && !existing) throw new AppError("not-found", "Profile");
    if (existing) await assertCanManagePerson(actor, existing);

    const input = saveInput.parse(raw);
    const now = new Date().toISOString();

    const areas = await getResearchAreasByIds(input.data.researchAreaIds);
    const person = buildPersonDoc(input.data, {
      now,
      by: actor.uid,
      researchAreaNames: areas.map((a) => a.name),
      existing: existing ?? undefined,
    });

    const currentYear = getDhakaYear();
    const typeOrYearChanged =
      !existing ||
      existing.type !== person.type ||
      existing.graduationYear !== person.graduationYear;
    if (
      typeOrYearChanged &&
      person.type === "student" &&
      person.graduationYear !== null &&
      person.graduationYear < currentYear
    ) {
      throw new AppError("validation", undefined, {
        fieldErrors: {
          graduationYear: `Set expected graduation year to ${currentYear} or later for current students, otherwise the scheduled job will transition them to Alumni.`,
        },
      });
    }

    if (person.studentIdNorm) {
      const clash = await getPersonByStudentId(person.studentIdNorm);
      if (clash && clash.id !== person.id)
        throw new AppError("validation", undefined, {
          fieldErrors: { studentId: `Already used by ${clash.fullName}` },
        });
    }

    const { change: photoChange } = await withCoverUpdate(
      {
        kind: "person-photo",
        mediaId: input.data.photoMediaId,
        previousPath: existing?.photoPath,
        actor,
        canOverrideOwner: true,
      },
      async ({ coverPath }) => {
        person.photoPath = coverPath;
        await savePerson(person);
      },
    );
    await upsertSearchDoc(personToSearchDoc(person, now));
    if (existing && existing.fullName !== person.fullName) await fanOutPersonRename(person);
    if (existing && existing.type !== person.type) {
      if (
        (existing.type === "student" && person.type === "alumni") ||
        (existing.type === "alumni" && person.type === "student")
      ) {
        await syncLinkedRoleForPersonType(person, person.type);
      }
      if (existing.type === "student" && person.type === "alumni") {
        await closePendingGraduationRequest(person.id);
      }
      await recountPublicStatsIfMemory();
    } else if (!existing && person.visibility === "public") {
      await recountPublicStatsIfMemory();
    }

    const fieldDiff = existing ? diffOf(existing, person) : null;
    const diff =
      photoChange !== "unchanged" ? { ...(fieldDiff ?? {}), photo: photoChange } : fieldDiff;
    await writeAudit({
      actor,
      action: existing ? "person.update" : "person.create",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff,
      ...(await requestMeta()),
    });
    invalidate(person.slug);
    if (existing && existing.fullName !== person.fullName) {
      revalidateTag(CACHE_TAGS.papers);
      revalidateTag(CACHE_TAGS.events);
      revalidateTag(CACHE_TAGS.projects);
      revalidateTag(CACHE_TAGS.achievements);
      revalidateTag(CACHE_TAGS.research);
    }
    return { id: person.id, slug: person.slug };
  });
}

export async function savePrivateContactAction(raw: unknown) {
  return safeAction("people.savePrivateContact", async () => {
    const actor = await requirePermission("directory:view-private-contact");
    const { id, data } = z
      .object({ id: z.string().min(1), data: personPrivateContactSchema })
      .parse(raw);
    const person = await getPersonById(id);
    if (!person) throw new AppError("not-found", "Profile");
    await assertCanManagePerson(actor, person);
    const clean = Object.fromEntries(
      Object.entries(data).map(([k, v]) => [
        k,
        typeof v === "string" && v.trim() ? v.trim() : null,
      ]),
    );
    await setPrivateContact(id, personPrivateContactSchema.parse(clean));
    await writeAudit({
      actor,
      action: "person.update-private-contact",
      targetType: "person",
      targetId: id,
      targetLabel: person.fullName,
      ...(await requestMeta()),
    });
  });
}

export async function deletePersonAction(raw: unknown) {
  return safeAction("people.delete", async () => {
    const actor = await requirePermission("people:delete");
    const { id } = z.object({ id: z.string().min(1) }).parse(raw);
    const person = await getPersonById(id);
    if (!person) throw new AppError("not-found", "Profile");
    await assertCanManagePerson(actor, person);
    if (person.paperCount > 0 || person.projectCount > 0)
      throw blocked(
        `${person.fullName} is credited on ${person.paperCount} paper(s) and ${person.projectCount} project(s). Set visibility to Hidden instead of deleting.`,
      );
    if (person.userUid) {
      const user = await getUserByUid(person.userUid);
      if (user) await updateUser(user.uid, { personId: null });
    }
    await deletePerson(id);
    await dropMediaObject(person.photoPath);
    await upsertSearchDoc(null, `person_${id}`);
    await writeAudit({
      actor,
      action: "person.delete",
      targetType: "person",
      targetId: id,
      targetLabel: person.fullName,
      ...(await requestMeta()),
    });
    invalidate(person.slug);
  });
}

function diffOf<T extends Record<string, unknown>>(a: T, b: T) {
  const keys = [
    "type",
    "firstName",
    "lastName",
    "studentId",
    "batch",
    "designation",
    "visibility",
    "rank",
    "graduationYear",
    "leadershipGroup",
    "labRole",
  ] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (a[k] !== b[k]) out[k] = { from: a[k] ?? null, to: b[k] ?? null };
  return Object.keys(out).length ? out : null;
}

export async function getPrivateContactForAdmin(personId: string) {
  const actor = await requirePermission("directory:view-private-contact");
  const person = await getPersonById(personId);
  if (!person) return null;
  await assertCanManagePerson(actor, person);
  return getPrivateContact(personId);
}
