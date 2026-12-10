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
import { recountPublicStatsIfMemory } from "@/features/site/site.repo";
import { CACHE_TAGS, entityTag, personTypeTag } from "@/lib/cache";
import { canManageLinkedPerson } from "@/lib/auth/admin-profile-guard";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { buildPersonDoc } from "@/lib/domain/person";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { dropMediaObject, withCoverUpdate, withCvUpdate } from "@/lib/media/commit";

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

type PersonCacheSnapshot = {
  slug: string;
  type: "student" | "alumni" | "teacher" | "staff";
  leadershipGroup: string | null;
  labRole: string | null;
  batch: string | null;
  visibility: string;
  fullName: string;
  designation: string | null;
  headline: string | null;
  message: string | null;
  photoPath: string | null;
  rank: number;
  supervisorKey: string | null;
  supervisorPersonId?: string | null;
  country: string | null;
  currentPosition: string | null;
  graduationYear: number | null;
  featured?: boolean;
};

function invalidatePerson(person: PersonCacheSnapshot, existing?: PersonCacheSnapshot | null) {
  revalidateTag(entityTag.person(person.slug));
  if (existing && existing.slug !== person.slug) {
    revalidateTag(entityTag.person(existing.slug));
    revalidatePath(`/people/${existing.slug}`);
  }
  const typeChanged = !existing || existing.type !== person.type;
  const visibilityChanged = !existing || existing.visibility !== person.visibility;
  const leadershipChanged = Boolean(person.leadershipGroup) || Boolean(existing?.leadershipGroup);
  const labRoleChanged = Boolean(person.labRole) || Boolean(existing?.labRole);
  const batchChanged = !existing || existing.batch !== person.batch || typeChanged;

  revalidateTag(personTypeTag(person.type));
  if (existing && existing.type !== person.type) {
    revalidateTag(personTypeTag(existing.type));
  }
  if (leadershipChanged) {
    revalidateTag(CACHE_TAGS.peopleLeadership);
    revalidatePath("/leadership");
  }
  if (labRoleChanged) {
    revalidateTag(CACHE_TAGS.peopleRoles);
    revalidatePath("/leadership");
  }
  if (batchChanged) {
    revalidateTag(CACHE_TAGS.peopleBatches);
  }
  if (typeChanged || visibilityChanged) {
    revalidateTag(CACHE_TAGS.stats);
  }

  const affectsHome =
    typeChanged ||
    visibilityChanged ||
    leadershipChanged ||
    batchChanged ||
    !existing ||
    existing.supervisorKey !== person.supervisorKey ||
    existing.country !== person.country ||
    existing.currentPosition !== person.currentPosition ||
    existing.graduationYear !== person.graduationYear ||
    Boolean(existing.featured) !== Boolean(person.featured);
  if (affectsHome) {
    revalidatePath("/");
  }
  revalidatePath("/portal/profile");
  revalidatePath("/portal/admin/people");
  revalidatePath(`/people/${person.slug}`);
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

    const {
      change: photoChange,
      result: { change: cvChange },
    } = await withCoverUpdate(
      {
        kind: "person-photo",
        mediaId: input.data.photoMediaId,
        previousPath: existing?.photoPath,
        actor,
        canOverrideOwner: true,
      },
      async ({ coverPath }) =>
        withCvUpdate(
          {
            cvId: input.data.cvMediaId,
            previousPath: existing?.cvPath,
            actor,
            canOverrideOwner: true,
          },
          async ({ cvPath }) => {
            person.photoPath = coverPath;
            person.cvPath = cvPath;
            await savePerson(person);
          },
        ),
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
    const diffExtra: Record<string, unknown> = { ...(fieldDiff ?? {}) };
    if (photoChange !== "unchanged") diffExtra.photo = photoChange;
    if (cvChange !== "unchanged") diffExtra.cv = cvChange;
    const diff = Object.keys(diffExtra).length > 0 ? diffExtra : null;
    await writeAudit({
      actor,
      action: existing ? "person.update" : "person.create",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff,
      ...(await requestMeta()),
    });
    invalidatePerson(person, existing);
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
    await Promise.all([dropMediaObject(person.photoPath), dropMediaObject(person.cvPath)]);
    await upsertSearchDoc(null, `person_${id}`);
    await writeAudit({
      actor,
      action: "person.delete",
      targetType: "person",
      targetId: id,
      targetLabel: person.fullName,
      ...(await requestMeta()),
    });
    invalidatePerson(person, null);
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
