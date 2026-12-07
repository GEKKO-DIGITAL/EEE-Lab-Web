"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { buildTextTokens, paperToSearchDoc } from "@eee/search";
import {
  COLLECTIONS,
  paperInput,
  publishStatus,
  type Paper,
  type Person,
  type ResearchArea,
  type User,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitDirectToPeople } from "@/features/notifications/emit";
import { deletePaper, getPaper, savePaper, updatePaper } from "@/features/papers/papers.repo";
import { getPeopleByIds } from "@/features/people/people.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requireMember, requestMeta } from "@/lib/auth/guards";
import { getDb, inc } from "@/lib/db";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId } from "@/lib/ids";

const idSchema = z.string().min(3).max(64);
const saveInput = z.object({
  id: idSchema.nullable().optional(),
  status: publishStatus,
  data: paperInput,
});

/** Teachers may edit papers they created or co-authored; admins may edit any. */
function canEditPaper(user: User, paper: Paper) {
  if (can(user.role, "papers:edit-any")) return true;
  if (!can(user.role, "papers:edit-own")) return false;
  return (
    paper.createdBy === user.uid || (!!user.personId && paper.authorIds.includes(user.personId))
  );
}

async function adjustCounters(authorIds: string[], areaIds: string[], delta: 1 | -1) {
  if (authorIds.length === 0 && areaIds.length === 0) return;
  const db = await getDb();
  const people = db.collection<Person>(COLLECTIONS.people);
  const areas = db.collection<ResearchArea>(COLLECTIONS.researchAreas);
  const batch = db.batch();
  for (const id of authorIds) batch.update(people, id, { paperCount: inc(delta) });
  for (const id of areaIds) batch.update(areas, id, { paperCount: inc(delta) });
  await batch.commit();
}

function invalidatePapers(id: string, authorSlugs: string[]) {
  revalidateTag(CACHE_TAGS.papers);
  revalidateTag(CACHE_TAGS.stats);
  revalidatePath("/papers");
  revalidatePath(`/papers/${id}`);
  for (const s of authorSlugs) revalidatePath(`/people/${s}`);
  revalidatePath("/portal/teach/papers");
  revalidatePath("/portal/admin/papers");
}

export async function savePaperAction(raw: unknown) {
  return safeAction("papers.save", async () => {
    const user = await requireMember();
    const input = saveInput.parse(raw);
    const d = input.data;
    const wantsPublish = input.status === "published";
    if (wantsPublish && !can(user.role, "papers:publish")) throw new AppError("forbidden");

    const internalIds = d.authors.map((a) => a.personId).filter((x): x is string => !!x);
    const [people, areas] = await Promise.all([
      getPeopleByIds(internalIds),
      getResearchAreasByIds(d.researchAreaIds),
    ]);
    const byId = new Map(people.map((p) => [p.id, p]));
    const authors = d.authors.map((a, i) => {
      const p = a.personId ? byId.get(a.personId) : undefined;
      return {
        personId: p?.id,
        name: p?.fullName ?? a.name,
        slug: p?.slug,
        order: i,
        external: !p,
        corresponding: a.corresponding,
      };
    });
    const authorIds = authors.map((a) => a.personId).filter((x): x is string => !!x);
    const authorNames = authors.map((a) => a.name);
    const fields = {
      title: d.title,
      titleLower: d.title.toLowerCase(),
      abstract: d.abstract?.trim() || null,
      year: d.year,
      venue: d.venue?.trim() || null,
      type: d.type,
      doi: d.doi?.trim() || null,
      externalUrl: d.externalUrl?.trim() || null,
      authors,
      authorIds,
      authorNames,
      researchAreaIds: areas.map((a) => a.id),
      tags: d.tags,
      featured: d.featured,
      status: input.status,
      searchTokens: buildTextTokens(d.title, [d.venue ?? "", ...authorNames, ...d.tags]),
    } satisfies Partial<Paper>;
    const authorSlugs = people.map((p) => p.slug);
    const now = new Date().toISOString();

    if (input.id) {
      const existing = await getPaper(input.id);
      if (!existing) throw new AppError("not-found", "Paper");
      if (!canEditPaper(user, existing)) throw new AppError("forbidden");
      if (!can(user.role, "papers:create")) throw new AppError("forbidden");
      const wasPublished = existing.status === "published";
      await updatePaper(existing.id, {
        ...fields,
        publishedAt: wantsPublish ? (existing.publishedAt ?? now) : existing.publishedAt,
      });
      // Counter deltas: unpublish → -1 old authors; publish → +1 new authors; stays published → diff.
      if (wasPublished) await adjustCounters(existing.authorIds, existing.researchAreaIds, -1);
      if (wantsPublish) await adjustCounters(authorIds, fields.researchAreaIds, 1);
      const merged: Paper = {
        ...existing,
        ...fields,
        publishedAt: wantsPublish ? (existing.publishedAt ?? now) : existing.publishedAt,
        updatedAt: now,
      };
      await upsertSearchDoc(paperToSearchDoc(merged, now), `paper_${existing.id}`);
      await writeAudit({
        actor: user,
        action: "paper.update",
        targetType: "paper",
        targetId: existing.id,
        targetLabel: d.title,
        diff: { status: [existing.status, input.status] },
        ...(await requestMeta()),
      });
      if (wantsPublish && !wasPublished && authorIds.length > 0) {
        await emitDirectToPeople({
          personIds: authorIds,
          excludeUid: user.uid,
          type: "paper.published",
          category: "paper",
          title: "Paper published",
          body: `You are listed as an author on "${merged.title}" (${merged.year}).`,
          href: `/papers/${existing.id}`,
          actorName: user.displayName,
          dedupeKey: `paper:publish:${existing.id}`,
        });
      }
      invalidatePapers(existing.id, authorSlugs);
      return { id: existing.id };
    }

    if (!can(user.role, "papers:create")) throw new AppError("forbidden");
    const paper: Paper = {
      id: newId(),
      tenantId: "eee",
      createdAt: now,
      updatedAt: now,
      createdBy: user.uid,
      ...fields,
      pdfPath: null,
      citationCount: null,
      publishedAt: wantsPublish ? now : null,
    };
    await savePaper(paper);
    if (wantsPublish) await adjustCounters(authorIds, paper.researchAreaIds, 1);
    await upsertSearchDoc(paperToSearchDoc(paper, now));
    await writeAudit({
      actor: user,
      action: "paper.create",
      targetType: "paper",
      targetId: paper.id,
      targetLabel: paper.title,
      ...(await requestMeta()),
    });
    if (wantsPublish && authorIds.length > 0) {
      await emitDirectToPeople({
        personIds: authorIds,
        excludeUid: user.uid,
        type: "paper.published",
        category: "paper",
        title: "Paper published",
        body: `You are listed as an author on "${paper.title}" (${paper.year}).`,
        href: `/papers/${paper.id}`,
        actorName: user.displayName,
        dedupeKey: `paper:publish:${paper.id}`,
      });
    }
    invalidatePapers(paper.id, authorSlugs);
    return { id: paper.id };
  });
}

export async function deletePaperAction(id: string) {
  return safeAction("papers.delete", async () => {
    const user = await requireMember();
    const paper = await getPaper(idSchema.parse(id));
    if (!paper) throw new AppError("not-found", "Paper");
    const own =
      paper.createdBy === user.uid &&
      can(user.role, "papers:edit-own") &&
      paper.status !== "published";
    if (!own && !can(user.role, "papers:delete")) throw new AppError("forbidden");
    if (paper.status === "published")
      await adjustCounters(paper.authorIds, paper.researchAreaIds, -1);
    await deletePaper(paper.id);
    await upsertSearchDoc(null, `paper_${paper.id}`);
    await writeAudit({
      actor: user,
      action: "paper.delete",
      targetType: "paper",
      targetId: paper.id,
      targetLabel: paper.title,
      ...(await requestMeta()),
    });
    const people = await getPeopleByIds(paper.authorIds);
    invalidatePapers(
      paper.id,
      people.map((p) => p.slug),
    );
  });
}
