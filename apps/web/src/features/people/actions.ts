"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { personToSearchDoc } from "@eee/search";
import { isAcademicProfile, mediaIdSchema, personSelfUpdateInput, type Person } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { syncProfileMrslPublications } from "@/features/papers/profile-sync";
import {
  getPersonById,
  getPrivateContact,
  updatePerson,
  updatePersonWithPrivateContact,
} from "@/features/people/people.repo";
import { getResearchAreasByIds, recountResearchAreas } from "@/features/research/research.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, entityTag, personTypeTag } from "@/lib/cache";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { cleanPublications } from "@/lib/domain/person";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { withCoverUpdate, withCvUpdate } from "@/lib/media/commit";

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

const photoOnlyInput = z
  .object({
    /** String commits a new upload; null removes the current photo. */
    photoMediaId: mediaIdSchema.nullable(),
  })
  .strict();

const cvOnlyInput = z
  .object({
    /** String commits a new upload; null removes the current CV. */
    cvMediaId: mediaIdSchema.nullable(),
  })
  .strict();

export async function updateMyProfileAction(input: unknown) {
  return safeAction("profile.update", async () => {
    const user = await requirePermission("profile:edit-own");
    if (!user.personId)
      throw new AppError("conflict", "Your account isn't linked to a directory profile yet");
    const person = await getPersonById(user.personId);
    if (!person || person.userUid !== user.uid) throw new AppError("forbidden");
    const data = personSelfUpdateInput.parse(input);

    const links = Object.fromEntries(
      Object.entries(data.links ?? {}).filter(([, v]) => v && v.trim()),
    ) as Person["links"];
    const contactEmails = (
      data.contactEmails ??
      (data.personalEmail?.trim() ? [data.personalEmail.trim()] : (person.contactEmails ?? []))
    )
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 3);
    const contactPhones = (
      data.contactPhones ??
      (data.phone?.trim() ? [data.phone.trim()] : (person.contactPhones ?? []))
    )
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, 3);

    const patch: Partial<Person> = {
      headline: clean(data.headline),
      bio: clean(data.bio),
      interests: (data.interests ?? []).map((i) => i.trim()).filter(Boolean),
      links,
      contactEmails,
      contactPhones,
    };
    if (data.gender !== undefined) patch.gender = data.gender;
    if (person.type === "alumni") {
      patch.currentPosition = clean(data.currentPosition);
      patch.currentOrganization = clean(data.currentOrganization);
    }
    if (isAcademicProfile(person)) {
      if (data.teachingExpertise !== undefined) {
        patch.teachingExpertise = data.teachingExpertise
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 50);
      }
      if (data.researchPublications !== undefined) {
        patch.researchPublications = cleanPublications(data.researchPublications);
      }
      if (data.projectsAndAwards !== undefined) {
        patch.projectsAndAwards = data.projectsAndAwards
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 50);
      }
      if (data.books !== undefined) {
        patch.books = data.books
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 50);
      }
      if (data.otherInfo !== undefined) patch.otherInfo = clean(data.otherInfo);
    }
    // Advisory leaders aren't research members (same rule as the admin form).
    if (data.researchAreaIds !== undefined && person.leadershipGroup !== "advisory") {
      const wanted = [...new Set(data.researchAreaIds)].slice(0, 6);
      const found = await getResearchAreasByIds(wanted);
      // Active areas can be picked; an area the person already had stays even if since hidden.
      const allowed = found.filter(
        (a) => a.active || (person.researchAreaIds ?? []).includes(a.id),
      );
      const byId = new Map(allowed.map((a) => [a.id, a]));
      const ids = wanted.filter((id) => byId.has(id));
      patch.researchAreaIds = ids;
      patch.researchAreaNames = ids.map((id) => byId.get(id)!.name);
    }
    if (person.leadershipGroup !== null && data.message !== undefined) {
      patch.message = clean(data.message);
    }
    const existing = (await getPrivateContact(person.id)) ?? {
      phone: null,
      personalEmail: null,
      address: null,
      emergencyContact: null,
    };
    const {
      coverPath: nextPhotoPath,
      change: photoChange,
      result: { cvPath: nextCvPath, change: cvChange, result: now },
    } = await withCoverUpdate(
      {
        kind: "person-photo",
        mediaId: data.photoMediaId,
        previousPath: person.photoPath,
        actor: user,
      },
      async ({ coverPath }) =>
        withCvUpdate(
          {
            cvId: data.cvMediaId,
            previousPath: person.cvPath,
            actor: user,
          },
          async ({ cvPath }) =>
            updatePersonWithPrivateContact(
              person.id,
              { ...patch, photoPath: coverPath, cvPath },
              {
                ...existing,
                // Keep private first entries in sync for office-only tools that still read them.
                phone: contactPhones[0] ?? null,
                personalEmail: contactEmails[0] ?? null,
              },
            ),
        ),
    );

    if (isAcademicProfile(person) && patch.researchPublications !== undefined) {
      await syncProfileMrslPublications({
        person,
        previous: person.researchPublications ?? [],
        next: patch.researchPublications,
        actorUid: user.uid,
        canPublish: can(user.role, "papers:publish"),
      });
    }

    const prevAreas = person.researchAreaIds ?? [];
    const areasChanged =
      patch.researchAreaIds !== undefined &&
      [...prevAreas].sort().join() !== [...patch.researchAreaIds].sort().join();
    if (areasChanged) {
      await recountResearchAreas([...prevAreas, ...(patch.researchAreaIds ?? [])]);
      revalidateTag(CACHE_TAGS.research);
      revalidatePath("/research");
      revalidatePath("/");
    }

    try {
      await upsertSearchDoc(
        personToSearchDoc(
          { ...person, ...patch, photoPath: nextPhotoPath, cvPath: nextCvPath, updatedAt: now },
          now,
        ),
        `person_${person.id}`,
      );
    } catch (err) {
      console.error("[profile.update] failed to refresh search doc", err);
    }

    const mediaDiff: Record<string, string> = {};
    if (photoChange !== "unchanged") mediaDiff.photo = photoChange;
    if (cvChange !== "unchanged") mediaDiff.cv = cvChange;

    await writeAudit({
      actor: user,
      action: "profile.update",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      ...(Object.keys(mediaDiff).length > 0 ? { diff: mediaDiff } : {}),
      ...(await requestMeta()),
    });
    revalidateTag(entityTag.person(person.slug));
    const listCardChanged =
      patch.headline !== person.headline ||
      (patch.gender !== undefined && patch.gender !== person.gender) ||
      photoChange !== "unchanged" ||
      JSON.stringify(patch.interests) !== JSON.stringify(person.interests) ||
      (person.type === "alumni" &&
        (patch.currentPosition !== person.currentPosition ||
          patch.currentOrganization !== person.currentOrganization));
    if (listCardChanged || areasChanged) {
      revalidateTag(personTypeTag(person.type));
      if (person.labRole !== null) revalidateTag(CACHE_TAGS.peopleRoles);
    }
    const leaderCardChanged =
      person.leadershipGroup !== null &&
      (photoChange !== "unchanged" ||
        patch.headline !== person.headline ||
        (patch.message !== undefined && patch.message !== person.message));
    if (leaderCardChanged) {
      revalidateTag(CACHE_TAGS.peopleLeadership);
      revalidatePath("/");
      revalidatePath("/(public)/leadership", "layout");
    }
    revalidatePath(`/people/${person.slug}`);
    revalidatePath("/portal/profile");
    revalidatePath("/portal");
    return { slug: person.slug };
  });
}

/** Replace or remove only the directory profile photo (used by the My Profile avatar pencil). */
export async function updateMyProfilePhotoAction(input: unknown) {
  return safeAction("profile.updatePhoto", async () => {
    const user = await requirePermission("profile:edit-own");
    if (!user.personId)
      throw new AppError("conflict", "Your account isn't linked to a directory profile yet");
    const person = await getPersonById(user.personId);
    if (!person || person.userUid !== user.uid) throw new AppError("forbidden");
    const data = photoOnlyInput.parse(input);

    const { coverPath: nextPhotoPath, change: photoChange } = await withCoverUpdate(
      {
        kind: "person-photo",
        mediaId: data.photoMediaId,
        previousPath: person.photoPath,
        actor: user,
      },
      async ({ coverPath }) => {
        await updatePerson(person.id, { photoPath: coverPath });
      },
    );

    try {
      const now = new Date().toISOString();
      await upsertSearchDoc(
        personToSearchDoc({ ...person, photoPath: nextPhotoPath, updatedAt: now }, now),
        `person_${person.id}`,
      );
    } catch (err) {
      console.error("[profile.updatePhoto] failed to refresh search doc", err);
    }

    await writeAudit({
      actor: user,
      action: "profile.update",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { photo: photoChange },
      ...(await requestMeta()),
    });
    revalidateTag(entityTag.person(person.slug));
    revalidateTag(personTypeTag(person.type));
    if (person.labRole !== null) revalidateTag(CACHE_TAGS.peopleRoles);
    revalidatePath(`/people/${person.slug}`);
    revalidatePath("/portal/profile");
    revalidatePath("/portal", "layout");
    if (person.leadershipGroup !== null) {
      revalidateTag(CACHE_TAGS.peopleLeadership);
      revalidatePath("/");
      revalidatePath("/(public)/leadership", "layout");
    } else if (person.featured || person.mentor) {
      revalidatePath("/");
    }
    return { slug: person.slug, photoPath: nextPhotoPath };
  });
}

/** Replace or remove only the directory CV PDF (used by My Profile CV upload). */
export async function updateMyProfileCvAction(input: unknown) {
  return safeAction("profile.updateCv", async () => {
    const user = await requirePermission("profile:edit-own");
    if (!user.personId)
      throw new AppError("conflict", "Your account isn't linked to a directory profile yet");
    const person = await getPersonById(user.personId);
    if (!person || person.userUid !== user.uid) throw new AppError("forbidden");
    const data = cvOnlyInput.parse(input);

    const { cvPath: nextCvPath, change: cvChange } = await withCvUpdate(
      {
        cvId: data.cvMediaId,
        previousPath: person.cvPath,
        actor: user,
      },
      async ({ cvPath }) => {
        await updatePerson(person.id, { cvPath });
      },
    );

    try {
      const now = new Date().toISOString();
      await upsertSearchDoc(
        personToSearchDoc({ ...person, cvPath: nextCvPath, updatedAt: now }, now),
        `person_${person.id}`,
      );
    } catch (err) {
      console.error("[profile.updateCv] failed to refresh search doc", err);
    }

    await writeAudit({
      actor: user,
      action: "profile.update",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      diff: { cv: cvChange },
      ...(await requestMeta()),
    });
    revalidateTag(entityTag.person(person.slug));
    revalidatePath(`/people/${person.slug}`);
    revalidatePath("/portal/profile");
    revalidatePath("/portal", "layout");
    return { slug: person.slug, cvPath: nextCvPath };
  });
}
