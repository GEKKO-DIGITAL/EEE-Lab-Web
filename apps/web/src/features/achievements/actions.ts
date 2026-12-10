"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { achievementToSearchDoc } from "@eee/search";
import { achievementInput, publishStatus, type Achievement } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectToPeople } from "@/features/notifications/emit";
import { getPeopleByIds, toRef } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/lib/cache";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId } from "@/lib/ids";

import { deleteAchievement, getAchievement, saveAchievement } from "./achievements.repo";

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

function invalidate(opts: { affectsPublic: boolean; affectsFeatured: boolean }) {
  revalidatePath("/portal/admin/achievements");
  if (!opts.affectsPublic) return;
  revalidateTag(CACHE_TAGS.achievementsList);
  if (opts.affectsFeatured) {
    revalidateTag(CACHE_TAGS.achievementsFeatured);
    revalidatePath("/");
  }
  revalidatePath("/achievements");
}

export async function saveAchievementAction(raw: unknown) {
  return safeAction("achievements.save", async () => {
    const actor = await requirePermission("achievements:manage");
    const { id, status, data } = z
      .object({
        id: z.string().min(1).nullable().optional(),
        status: publishStatus,
        data: achievementInput,
      })
      .parse(raw);
    const existing = id ? await getAchievement(id) : null;
    if (id && !existing) throw new AppError("not-found", "Achievement");
    const people = await getPeopleByIds(data.recipientIds);
    const recipients = data.recipientIds.flatMap((pid) => {
      const p = people.find((x) => x.id === pid);
      return p ? [toRef(p)] : [];
    });
    const now = new Date().toISOString();
    const doc: Achievement = {
      id: existing?.id ?? newId(),
      tenantId: existing?.tenantId ?? "eee",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      createdBy: existing?.createdBy ?? actor.uid,
      title: data.title.trim(),
      kind: data.kind,
      year: data.year,
      awardedBy: blank(data.awardedBy),
      description: blank(data.description),
      recipients,
      recipientIds: recipients.map((r) => r.personId),
      amount: data.amount ?? null,
      link: blank(data.link),
      status,
      featured: data.featured,
    };
    await saveAchievement(doc);
    await upsertSearchDoc(achievementToSearchDoc(doc, now), `achievement_${doc.id}`);
    await writeAudit({
      actor,
      action: existing ? "achievement.update" : "achievement.create",
      targetType: "achievement",
      targetId: doc.id,
      targetLabel: doc.title,
      ...(await requestMeta()),
    });
    if (status === "published" && existing?.status !== "published" && doc.recipientIds.length > 0) {
      await emitDirectToPeople({
        personIds: doc.recipientIds,
        excludeUid: actor.uid,
        type: "achievement.awarded",
        category: "achievement",
        title: "New achievement recorded",
        body: `You were recognized for "${doc.title}" (${doc.year}).`,
        href: "/achievements",
        actorName: actor.displayName,
        dedupeKey: `achievement:publish:${doc.id}`,
      });
    }
    const affectsPublic = status === "published" || existing?.status === "published";
    invalidate({
      affectsPublic,
      affectsFeatured: affectsPublic && (doc.featured || Boolean(existing?.featured)),
    });
    if (affectsPublic) {
      for (const r of recipients) if (r.slug) revalidatePath(`/people/${r.slug}`);
    }
    return { id: doc.id };
  });
}

export async function deleteAchievementAction(raw: unknown) {
  return safeAction("achievements.delete", async () => {
    const actor = await requirePermission("achievements:manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(raw);
    const a = await getAchievement(id);
    if (!a) throw new AppError("not-found", "Achievement");
    await deleteAchievement(id);
    await upsertSearchDoc(null, `achievement_${id}`);
    await writeAudit({
      actor,
      action: "achievement.delete",
      targetType: "achievement",
      targetId: id,
      targetLabel: a.title,
      ...(await requestMeta()),
    });
    invalidate({
      affectsPublic: a.status === "published",
      affectsFeatured: a.status === "published" && a.featured,
    });
  });
}
