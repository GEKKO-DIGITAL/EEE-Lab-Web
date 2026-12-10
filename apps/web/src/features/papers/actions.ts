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
import { getPaper, savePaper, updatePaper } from "@/features/papers/papers.repo";
import { getPeopleByIds } from "@/features/people/people.repo";
import { getResearchAreasByIds } from "@/features/research/research.repo";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { requireMember, requirePermission, requestMeta } from "@/lib/auth/guards";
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
  const uniqueAuthors = [...new Set(authorIds)];
  const uniqueAreas = [...new Set(areaIds)];
  if (uniqueAuthors.length === 0 && uniqueAreas.length === 0) return;
  const db = await getDb();
  const people = db.collection<Person>(COLLECTIONS.people);
  const areas = db.collection<ResearchArea>(COLLECTIONS.researchAreas);
  const [existingPeople, existingAreas] = await Promise.all([
    uniqueAuthors.length > 0 ? people.getMany(uniqueAuthors) : Promise.resolve([]),
    uniqueAreas.length > 0 ? areas.getMany(uniqueAreas) : Promise.resolve([]),
  ]);
  if (existingPeople.length === 0 && existingAreas.length === 0) return;
  const batch = db.batch();
  for (const p of existingPeople) batch.update(people, p.id, { paperCount: inc(delta) });
  for (const a of existingAreas) batch.update(areas, a.id, { paperCount: inc(delta) });
  await batch.commit();
}

async function applyCounterDiff(
  oldAuthorIds: string[],
  newAuthorIds: string[],
  oldAreaIds: string[],
  newAreaIds: string[],
) {
  const oldAuthors = new Set(oldAuthorIds);
  const newAuthors = new Set(newAuthorIds);
  const oldAreas = new Set(oldAreaIds);
  const newAreas = new Set(newAreaIds);

  const removedAuthors = [...oldAuthors].filter((id) => !newAuthors.has(id));
  const addedAuthors = [...newAuthors].filter((id) => !oldAuthors.has(id));
  const removedAreas = [...oldAreas].filter((id) => !newAreas.has(id));
  const addedAreas = [...newAreas].filter((id) => !oldAreas.has(id));

  const allAuthorIds = [...removedAuthors, ...addedAuthors];
  const allAreaIds = [...removedAreas, ...addedAreas];
  if (allAuthorIds.length === 0 && allAreaIds.length === 0) return;

  const db = await getDb();
  const people = db.collection<Person>(COLLECTIONS.people);
  const areas = db.collection<ResearchArea>(COLLECTIONS.researchAreas);
  const [existingPeople, existingAreas] = await Promise.all([
    allAuthorIds.length > 0 ? people.getMany(allAuthorIds) : Promise.resolve([]),
    allAreaIds.length > 0 ? areas.getMany(allAreaIds) : Promise.resolve([]),
  ]);
  const existingPersonIds = new Set(existingPeople.map((p) => p.id));
  const existingAreaIds = new Set(existingAreas.map((a) => a.id));

  const batch = db.batch();
  let writes = 0;
  for (const id of removedAuthors) {
    if (existingPersonIds.has(id)) {
      batch.update(people, id, { paperCount: inc(-1) });
      writes++;
    }
  }
  for (const id of addedAuthors) {
    if (existingPersonIds.has(id)) {
      batch.update(people, id, { paperCount: inc(1) });
      writes++;
    }
  }
  for (const id of removedAreas) {
    if (existingAreaIds.has(id)) {
      batch.update(areas, id, { paperCount: inc(-1) });
      writes++;
    }
  }
  for (const id of addedAreas) {
    if (existingAreaIds.has(id)) {
      batch.update(areas, id, { paperCount: inc(1) });
      writes++;
    }
  }
  if (writes > 0) await batch.commit();
}

function invalidatePapers(opts: {
  id: string;
  authorIds: string[];
  authorSlugs: string[];
  affectsPublic: boolean;
  affectsFeatured: boolean;
  affectsYears: boolean;
  statusChanged: boolean;
}) {
  revalidatePath("/portal/papers");
  revalidatePath("/portal/teach/papers");
  revalidatePath("/portal/admin/papers");
  if (opts.statusChanged) {
    revalidateTag(CACHE_TAGS.badges);
  }
  if (!opts.affectsPublic) return;

  revalidateTag(entityTag.paper(opts.id));
  revalidateTag(CACHE_TAGS.papersList);
  revalidateTag(CACHE_TAGS.papersRecent);
  for (const aid of new Set(opts.authorIds)) revalidateTag(entityTag.papersByAuthor(aid));
  if (opts.affectsFeatured) revalidateTag(CACHE_TAGS.papersFeatured);
  if (opts.affectsYears) revalidateTag(CACHE_TAGS.papersYears);
  if (opts.statusChanged) revalidateTag(CACHE_TAGS.stats);

  revalidatePath("/");
  revalidatePath("/papers");
  revalidatePath(`/papers/${opts.id}`);
  revalidatePath("/research");
  for (const s of new Set(opts.authorSlugs)) revalidatePath(`/people/${s}`);
}

export async function savePaperAction(raw: unknown) {
  return safeAction("papers.save", async () => {
    const user = await requireMember();
    const input = saveInput.parse(raw);
    const d = input.data;
    const wantsPublish = input.status === "published";
    if (
      !can(user.role, "papers:publish") &&
      input.status !== "draft" &&
      input.status !== "review"
    ) {
      throw new AppError("forbidden");
    }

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
      featured: can(user.role, "papers:edit-any") ? d.featured : false,
      mrslAffiliated: d.mrslAffiliated,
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
      // Once published, a non-publisher may only change a paper they created themselves (which
      // sends it back to admin review). Co-authors can't unpublish or rewrite someone else's paper.
      if (
        existing.status === "published" &&
        !can(user.role, "papers:publish") &&
        !can(user.role, "papers:edit-any") &&
        existing.createdBy !== user.uid
      ) {
        throw new AppError(
          "forbidden",
          "Only the submitter or lab staff can change a published paper",
        );
      }
      const wasPublished = existing.status === "published";
      const updateFields = {
        ...fields,
        featured: can(user.role, "papers:edit-any") ? d.featured : existing.featured,
        publishedAt: wantsPublish ? (existing.publishedAt ?? now) : existing.publishedAt,
      };
      await updatePaper(existing.id, updateFields);
      // Counter deltas: unpublish → -1 old; publish → +1 new; stays published → net diff in one batch.
      if (wasPublished && wantsPublish) {
        await applyCounterDiff(
          existing.authorIds,
          authorIds,
          existing.researchAreaIds,
          fields.researchAreaIds,
        );
      } else if (wasPublished) {
        await adjustCounters(existing.authorIds, existing.researchAreaIds, -1);
      } else if (wantsPublish) {
        await adjustCounters(authorIds, fields.researchAreaIds, 1);
      }
      const merged: Paper = {
        ...existing,
        ...updateFields,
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
      const removedAuthorIds = existing.authorIds.filter((id) => !authorIds.includes(id));
      const removedAuthors =
        removedAuthorIds.length > 0 ? await getPeopleByIds(removedAuthorIds) : [];
      invalidatePapers({
        id: existing.id,
        authorIds: [...authorIds, ...removedAuthorIds],
        authorSlugs: [...authorSlugs, ...removedAuthors.map((p) => p.slug)],
        affectsPublic: wasPublished || wantsPublish,
        affectsFeatured:
          existing.featured ||
          updateFields.featured ||
          (existing.mrslAffiliated !== false) !== updateFields.mrslAffiliated,
        affectsYears:
          wasPublished !== wantsPublish ||
          existing.year !== d.year ||
          (existing.mrslAffiliated !== false) !== updateFields.mrslAffiliated,
        statusChanged: existing.status !== input.status,
      });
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
    invalidatePapers({
      id: paper.id,
      authorIds,
      authorSlugs,
      affectsPublic: wantsPublish,
      affectsFeatured: wantsPublish && paper.featured,
      affectsYears: wantsPublish,
      statusChanged: input.status === "review" || wantsPublish,
    });
    return { id: paper.id };
  });
}

export async function approvePaperAction(id: string) {
  return safeAction("papers.approve", async () => {
    const user = await requirePermission("papers:edit-any");
    const paperId = idSchema.parse(id);
    const db = await getDb();
    const papersCol = db.collection<Paper>(COLLECTIONS.papers);

    const txResult = await db.transaction(async (tx) => {
      const current = await tx.get(papersCol, paperId);
      if (!current) throw new AppError("not-found", "Paper");
      if (current.status === "archived") {
        throw new AppError("conflict", "Archived papers cannot be approved directly");
      }
      if (current.status === "published") {
        return { paper: current, alreadyPublished: true as const, now: current.updatedAt };
      }
      const now = db.now();
      const publishedAt = current.publishedAt ?? now;
      tx.update(papersCol, current.id, { status: "published", publishedAt, updatedAt: now });
      return {
        paper: { ...current, status: "published" as const, publishedAt, updatedAt: now },
        previousStatus: current.status,
        alreadyPublished: false as const,
        now,
      };
    });

    if (txResult.alreadyPublished) return { id: txResult.paper.id };

    const { paper, previousStatus, now } = txResult;
    await adjustCounters(paper.authorIds, paper.researchAreaIds, 1);
    await upsertSearchDoc(paperToSearchDoc(paper, now), `paper_${paper.id}`);
    await writeAudit({
      actor: user,
      action: "paper.approve",
      targetType: "paper",
      targetId: paper.id,
      targetLabel: paper.title,
      diff: { status: [previousStatus, "published"] },
      ...(await requestMeta()),
    });
    if (paper.authorIds.length > 0) {
      await emitDirectToPeople({
        personIds: paper.authorIds,
        excludeUid: user.uid,
        type: "paper.published",
        category: "paper",
        title: "Paper approved & published",
        body: `Your paper "${paper.title}" (${paper.year}) has been approved and published.`,
        href: `/papers/${paper.id}`,
        actorName: user.displayName,
        dedupeKey: `paper:publish:${paper.id}`,
      });
    }
    const people = await getPeopleByIds(paper.authorIds);
    invalidatePapers({
      id: paper.id,
      authorIds: paper.authorIds,
      authorSlugs: people.map((p) => p.slug),
      affectsPublic: true,
      affectsFeatured: paper.featured,
      affectsYears: true,
      statusChanged: true,
    });
    return { id: paper.id };
  });
}

export async function deletePaperAction(id: string) {
  return safeAction("papers.delete", async () => {
    const user = await requireMember();
    const paper = await getPaper(idSchema.parse(id));
    if (!paper) throw new AppError("not-found", "Paper");
    // Students may withdraw only unpublished submissions; teachers keep control of their own papers.
    const own =
      paper.createdBy === user.uid &&
      can(user.role, "papers:edit-own") &&
      (paper.status !== "published" || can(user.role, "papers:publish"));
    if (!own && !can(user.role, "papers:delete")) throw new AppError("forbidden");

    const db = await getDb();
    const papersCol = db.collection<Paper>(COLLECTIONS.papers);
    const peopleCol = db.collection<Person>(COLLECTIONS.people);
    const areasCol = db.collection<ResearchArea>(COLLECTIONS.researchAreas);
    const uniqueAuthors = [...new Set(paper.authorIds)];
    const uniqueAreas = [...new Set(paper.researchAreaIds)];
    const [existingPeople, existingAreas] =
      paper.status === "published"
        ? await Promise.all([
            uniqueAuthors.length > 0 ? peopleCol.getMany(uniqueAuthors) : Promise.resolve([]),
            uniqueAreas.length > 0 ? areasCol.getMany(uniqueAreas) : Promise.resolve([]),
          ])
        : [[], []];

    const batch = db.batch();
    batch.delete(papersCol, paper.id);
    for (const p of existingPeople) batch.update(peopleCol, p.id, { paperCount: inc(-1) });
    for (const a of existingAreas) batch.update(areasCol, a.id, { paperCount: inc(-1) });
    await batch.commit();

    await upsertSearchDoc(null, `paper_${paper.id}`);
    await writeAudit({
      actor: user,
      action: "paper.delete",
      targetType: "paper",
      targetId: paper.id,
      targetLabel: paper.title,
      ...(await requestMeta()),
    });
    const authorSlugs =
      existingPeople.length > 0
        ? existingPeople.map((p) => p.slug)
        : (await getPeopleByIds(paper.authorIds)).map((p) => p.slug);
    invalidatePapers({
      id: paper.id,
      authorIds: paper.authorIds,
      authorSlugs,
      affectsPublic: paper.status === "published",
      affectsFeatured: paper.status === "published" && paper.featured,
      affectsYears: paper.status === "published",
      statusChanged: paper.status === "published" || paper.status === "review",
    });
  });
}
