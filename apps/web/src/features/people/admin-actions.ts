"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import type { Role } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import {
  getDhakaYear,
  personAdminInput,
  personPrivateContactSchema,
  spotlightLimitFor,
  type Person,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { getUserByUid, updateUser } from "@/features/auth/users.repo";
import {
  closePendingGraduationRequest,
  syncLinkedRoleForPersonType,
} from "@/features/graduation/transition";
import { syncProfileMrslPublications } from "@/features/papers/profile-sync";
import { fanOutPersonRename } from "@/features/people/fanout";
import {
  deletePerson,
  getPersonById,
  getPersonByStudentId,
  getPrivateContact,
  listFeaturedPeopleByType,
  savePerson,
  setPrivateContact,
  updatePerson,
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
  mentor?: boolean;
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
    Boolean(existing.featured) !== Boolean(person.featured) ||
    Boolean(existing.mentor) !== Boolean(person.mentor);
  if (affectsHome) {
    revalidatePath("/");
  }
  if (
    person.type === "alumni" ||
    existing?.type === "alumni" ||
    Boolean(person.mentor) ||
    Boolean(existing?.mentor)
  ) {
    revalidatePath("/people/alumni");
    revalidatePath("/people/mentors");
  }
  revalidatePath("/portal/profile");
  revalidatePath("/portal/admin/people");
  revalidatePath(`/people/${person.slug}`);
}

function spotlightOrderKey(p: Pick<Person, "featuredAt" | "updatedAt" | "createdAt">): string {
  return p.featuredAt ?? p.updatedAt ?? p.createdAt ?? "";
}

function spotlightBucketFor(
  p: Pick<Person, "type" | "mentor">,
): "student" | "alumni" | "mentor" | null {
  if (p.type === "student") return "student";
  if (p.type === "alumni") return p.mentor ? "mentor" : "alumni";
  return null;
}

/**
 * Keep at most `spotlightLimitFor(bucket)` highlighted people (including `keepId`).
 * When over capacity, automatically un-highlights the oldest highlighted profile(s).
 */
async function enforceSpotlightCap(opts: {
  bucket: "student" | "alumni" | "mentor";
  keepId: string;
  now: string;
  actor: Awaited<ReturnType<typeof requirePermission>>;
  meta: Awaited<ReturnType<typeof requestMeta>>;
}): Promise<string[]> {
  const cap = spotlightLimitFor(opts.bucket);
  const others = (await listFeaturedPeopleByType(opts.bucket)).filter((p) => p.id !== opts.keepId);
  if (others.length < cap) return [];

  // Keep the newest (cap - 1) others; evict the oldest highlighted ones.
  const sortedNewestFirst = [...others].sort((a, b) => {
    const cmp = spotlightOrderKey(b).localeCompare(spotlightOrderKey(a));
    return cmp !== 0 ? cmp : b.id.localeCompare(a.id);
  });
  const toEvict = sortedNewestFirst.slice(cap - 1);

  for (const evicted of toEvict) {
    await updatePerson(evicted.id, { featured: false, featuredAt: null, updatedAt: opts.now });
    await writeAudit({
      actor: opts.actor,
      action: "person.update",
      targetType: "person",
      targetId: evicted.id,
      targetLabel: evicted.fullName,
      diff: { featured: { from: true, to: false } },
      ...opts.meta,
    });
    revalidatePath(`/people/${evicted.slug}`);
  }
  return toEvict.map((p) => p.fullName);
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
    if (input.data.researchPublications !== undefined) {
      await syncProfileMrslPublications({
        person,
        previous: existing?.researchPublications ?? [],
        next: person.researchPublications ?? [],
        actorUid: actor.uid,
      });
    }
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

    const meta = await requestMeta();
    const bucket = spotlightBucketFor(person);
    const unhighlighted =
      person.featured && bucket
        ? await enforceSpotlightCap({
            bucket,
            keepId: person.id,
            now,
            actor,
            meta,
          })
        : [];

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
      ...meta,
    });
    invalidatePerson(person, existing);
    if (existing && existing.fullName !== person.fullName) {
      revalidateTag(CACHE_TAGS.papers);
      revalidateTag(CACHE_TAGS.events);
      revalidateTag(CACHE_TAGS.projects);
      revalidateTag(CACHE_TAGS.achievements);
      revalidateTag(CACHE_TAGS.research);
    }
    return { id: person.id, slug: person.slug, unhighlighted };
  });
}

const featuredInput = z.object({
  id: z.string().min(1),
  featured: z.boolean(),
});

export async function setPersonFeaturedAction(raw: unknown) {
  return safeAction("people.setFeatured", async () => {
    const actor = await requirePermission("people:edit");
    const { id, featured } = featuredInput.parse(raw);
    const existing = await getPersonById(id);
    if (!existing) throw new AppError("not-found", "Profile");
    await assertCanManagePerson(actor, existing);
    const bucket = spotlightBucketFor(existing);
    if (!bucket) {
      throw blocked(
        "Only students, alumni, and mentors can be highlighted in the homepage spotlight.",
      );
    }
    const nextFeatured = Boolean(featured);
    if (Boolean(existing.featured) === nextFeatured) {
      return { id: existing.id, featured: nextFeatured, unhighlighted: [] as string[] };
    }
    const now = new Date().toISOString();
    const featuredAt = nextFeatured ? now : null;
    await updatePerson(existing.id, { featured: nextFeatured, featuredAt, updatedAt: now });
    const updated = { ...existing, featured: nextFeatured, featuredAt, updatedAt: now };
    const meta = await requestMeta();
    const unhighlighted = nextFeatured
      ? await enforceSpotlightCap({
          bucket,
          keepId: existing.id,
          now,
          actor,
          meta,
        })
      : [];
    await writeAudit({
      actor,
      action: "person.update",
      targetType: "person",
      targetId: existing.id,
      targetLabel: existing.fullName,
      diff: { featured: { from: Boolean(existing.featured), to: nextFeatured } },
      ...meta,
    });
    invalidatePerson(updated, existing);
    return { id: existing.id, featured: nextFeatured, unhighlighted };
  });
}

const mentorInput = z.object({
  id: z.string().min(1),
  mentor: z.boolean(),
});

export async function setPersonMentorAction(raw: unknown) {
  return safeAction("people.setMentor", async () => {
    const actor = await requirePermission("people:edit");
    const { id, mentor } = mentorInput.parse(raw);
    const existing = await getPersonById(id);
    if (!existing) throw new AppError("not-found", "Profile");
    await assertCanManagePerson(actor, existing);
    if (existing.type !== "alumni") {
      throw blocked("Only alumni profiles can be assigned to the Mentor category.");
    }
    const nextMentor = Boolean(mentor);
    if (Boolean(existing.mentor) === nextMentor) {
      return { id: existing.id, mentor: nextMentor };
    }
    const now = new Date().toISOString();
    const patch: Partial<Person> = nextMentor
      ? { mentor: true, featured: false, featuredAt: null, updatedAt: now }
      : { mentor: false, updatedAt: now };
    await updatePerson(existing.id, patch);
    const updated: Person = { ...existing, ...patch };
    await upsertSearchDoc(personToSearchDoc(updated, now));
    await writeAudit({
      actor,
      action: "person.update",
      targetType: "person",
      targetId: existing.id,
      targetLabel: existing.fullName,
      diff: {
        mentor: { from: Boolean(existing.mentor), to: nextMentor },
        ...(nextMentor && existing.featured ? { featured: { from: true, to: false } } : {}),
      },
      ...(await requestMeta()),
    });
    invalidatePerson(updated, existing);
    return { id: existing.id, mentor: nextMentor };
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
    if ((person.researchPublications ?? []).some((p) => p.mrslAffiliated)) {
      await syncProfileMrslPublications({
        person,
        previous: person.researchPublications ?? [],
        next: [],
        actorUid: actor.uid,
      });
    }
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
    "featured",
    "mentor",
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
