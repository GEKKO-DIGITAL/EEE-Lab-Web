"use server";

import { revalidatePath, revalidateTag } from "next/cache";

import { personSelfUpdateInput, type Person } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import {
  getPersonById,
  getPrivateContact,
  setPrivateContact,
  updatePerson,
} from "@/features/people/people.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { withCoverUpdate } from "@/lib/media/commit";

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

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
    const patch: Partial<Person> = {
      headline: clean(data.headline),
      bio: clean(data.bio),
      interests: (data.interests ?? []).map((i) => i.trim()).filter(Boolean),
      links,
    };
    if (person.type === "alumni") {
      patch.currentPosition = clean(data.currentPosition);
      patch.currentOrganization = clean(data.currentOrganization);
    }

    const { change: photoChange } = await withCoverUpdate(
      {
        kind: "person-photo",
        mediaId: data.photoMediaId,
        previousPath: person.photoPath,
        actor: user,
      },
      async ({ coverPath }) => {
        await updatePerson(person.id, { ...patch, photoPath: coverPath });
      },
    );

    const existing = (await getPrivateContact(person.id)) ?? {
      phone: null,
      personalEmail: null,
      address: null,
      emergencyContact: null,
    };
    await setPrivateContact(person.id, {
      ...existing,
      phone: clean(data.phone),
      personalEmail: clean(data.personalEmail),
    });

    await writeAudit({
      actor: user,
      action: "profile.update",
      targetType: "person",
      targetId: person.id,
      targetLabel: person.fullName,
      ...(photoChange !== "unchanged" ? { diff: { photo: photoChange } } : {}),
      ...(await requestMeta()),
    });
    revalidateTag(CACHE_TAGS.people);
    revalidatePath(`/people/${person.slug}`);
    revalidatePath("/portal/profile");
    revalidatePath("/portal");
    return { slug: person.slug };
  });
}
