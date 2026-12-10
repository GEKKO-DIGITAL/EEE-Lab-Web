"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { researchAreaToSearchDoc } from "@eee/search";
import { researchAreaInput, type ResearchArea } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectToPeople } from "@/features/notifications/emit";
import { getPersonById } from "@/features/people/people.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";
import { withCoverUpdate } from "@/lib/media/commit";

import {
  getResearchArea,
  listResearchAreas,
  saveResearchArea,
  updateResearchArea,
} from "./research.repo";

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

function invalidate(slug?: string) {
  revalidateTag(CACHE_TAGS.research);
  revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/");
  revalidatePath("/portal/admin/research-areas");
  revalidatePath("/research");
  if (slug) revalidatePath(`/research/${slug}`);
}

export async function saveResearchAreaAction(raw: unknown) {
  return safeAction("research.save", async () => {
    const actor = await requirePermission("research:manage");
    const { id, data } = z
      .object({ id: z.string().min(1).optional(), data: researchAreaInput })
      .parse(raw);
    const existing = id ? await getResearchArea(id) : null;
    if (id && !existing) throw new AppError("not-found", "Research area");
    const head = data.headPersonId ? await getPersonById(data.headPersonId) : null;
    if (data.headPersonId && !head)
      throw new AppError("validation", undefined, {
        fieldErrors: { headPersonId: "That person no longer exists." },
      });
    const nextOrder =
      existing !== null
        ? existing.order
        : Math.min(
            999,
            (await listResearchAreas({ includeInactive: true })).reduce(
              (max, a) => Math.max(max, a.order),
              0,
            ) + 1,
          );
    const now = new Date().toISOString();
    const { change: coverChange, result: area } = await withCoverUpdate(
      {
        kind: "research-cover",
        mediaId: data.coverMediaId,
        previousPath: existing?.coverPath,
        actor,
        canOverrideOwner: true,
      },
      async ({ coverPath }) => {
        const next: ResearchArea = {
          id: existing?.id ?? newId(),
          tenantId: existing?.tenantId ?? "eee",
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          createdBy: existing?.createdBy ?? actor.uid,
          slug: existing?.slug ?? slugWithSuffix(data.name),
          name: data.name.trim(),
          summary: blank(data.summary),
          description: blank(data.description),
          headPersonId: head?.id ?? null,
          headName: head?.fullName ?? null,
          coverPath,
          icon: data.icon || "cpu",
          memberCount: existing?.memberCount ?? 0,
          paperCount: existing?.paperCount ?? 0,
          projectCount: existing?.projectCount ?? 0,
          order: nextOrder,
          active: data.active,
        };
        await saveResearchArea(next);
        return next;
      },
    );
    await upsertSearchDoc(researchAreaToSearchDoc(area, now), `research_${area.id}`);
    await writeAudit({
      actor,
      action: existing ? "research.update" : "research.create",
      targetType: "researchArea",
      targetId: area.id,
      targetLabel: area.name,
      ...(coverChange !== "unchanged" ? { diff: { cover: coverChange } } : {}),
      ...(await requestMeta()),
    });
    if (head && head.id !== existing?.headPersonId) {
      await emitDirectToPeople({
        personIds: [head.id],
        excludeUid: actor.uid,
        type: "research.head_assigned",
        category: "system",
        title: "Research area assignment",
        body: `You have been assigned as head of the ${area.name} research area.`,
        href: `/research/${area.slug}`,
        actorName: actor.displayName,
        dedupeKey: `research:head:${area.id}:${head.id}:${now}`,
      });
    }
    invalidate(area.slug);
    return { id: area.id };
  });
}

export async function toggleResearchAreaAction(raw: unknown) {
  return safeAction("research.toggle", async () => {
    const actor = await requirePermission("research:manage");
    const { id, active } = z.object({ id: z.string().min(1), active: z.boolean() }).parse(raw);
    const area = await getResearchArea(id);
    if (!area) throw new AppError("not-found", "Research area");
    await updateResearchArea(id, { active });
    const now = new Date().toISOString();
    await upsertSearchDoc(researchAreaToSearchDoc({ ...area, active }, now), `research_${id}`);
    await writeAudit({
      actor,
      action: active ? "research.activate" : "research.deactivate",
      targetType: "researchArea",
      targetId: id,
      targetLabel: area.name,
      ...(await requestMeta()),
    });
    invalidate(area.slug);
  });
}

export async function reorderResearchAreasAction(raw: unknown) {
  return safeAction("research.reorder", async () => {
    const actor = await requirePermission("research:manage");
    const { orderedIds } = z
      .object({ orderedIds: z.array(z.string().min(1)).min(1).max(50) })
      .parse(raw);
    const unique = [...new Set(orderedIds)];
    await Promise.all(unique.map((id, idx) => updateResearchArea(id, { order: idx + 1 })));
    await writeAudit({
      actor,
      action: "research.reorder",
      targetType: "researchArea",
      targetId: unique[0]!,
      targetLabel: `${unique.length} research areas`,
      ...(await requestMeta()),
    });
    invalidate();
  });
}
