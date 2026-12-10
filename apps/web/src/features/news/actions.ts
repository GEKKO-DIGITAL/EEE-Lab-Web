"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { can } from "@eee/rbac";
import { newsToSearchDoc } from "@eee/search";
import { audienceToRoleRooms, newsInput, publishStatus, type News } from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { emitBroadcastNotification } from "@/features/notifications/emit";
import { upsertSearchDoc } from "@/features/search/search.repo";
import { CACHE_TAGS, entityTag } from "@/lib/cache";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { buildNewsDoc } from "@/lib/domain/content";
import { AppError } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { dropMediaObject, withCoverUpdate } from "@/lib/media/commit";

import { deleteNews, getNews, saveNews } from "./news.repo";

const saveInput = z.object({
  id: z.string().min(1).nullable().optional(),
  status: publishStatus,
  data: newsInput,
});

function invalidateNews(opts: { slug: string; affectsPublic: boolean; affectsPinned: boolean }) {
  revalidatePath("/portal/news");
  revalidatePath("/portal/admin/news");
  if (!opts.affectsPublic) return;

  revalidateTag(entityTag.news(opts.slug));
  revalidateTag(CACHE_TAGS.newsList);
  if (opts.affectsPinned) revalidateTag(CACHE_TAGS.newsPinned);
  revalidatePath("/");
  revalidatePath("/news");
  revalidatePath(`/news/${opts.slug}`);
}

export async function saveNewsAction(raw: unknown) {
  return safeAction("news.save", async () => {
    const actor = await requirePermission("news:draft");
    const input = saveInput.parse(raw);
    const existing = input.id ? await getNews(input.id) : null;
    if (input.id && !existing) throw new AppError("not-found", "Article");
    // Teachers may only touch their own drafts; publishing/unpublishing needs the admin permission.
    const isPublisher = can(actor.role, "news:publish");
    if (
      existing &&
      !isPublisher &&
      (existing.createdBy !== actor.uid || existing.status === "published")
    )
      throw new AppError("forbidden");
    if (!isPublisher && input.status !== "draft") throw new AppError("forbidden");

    const now = new Date().toISOString();
    const doc: News = buildNewsDoc(input.data, {
      now,
      by: actor.uid,
      authorName: actor.displayName,
      existing: existing ?? undefined,
    });
    doc.status = input.status;
    doc.publishedAt =
      input.status === "published"
        ? (existing?.publishedAt ?? now)
        : (existing?.publishedAt ?? null);
    if (input.status === "published" && (!existing || existing.status !== "published"))
      doc.publishedAt = now;

    const { change: coverChange } = await withCoverUpdate(
      {
        kind: "news-cover",
        mediaId: input.data.coverMediaId,
        previousPath: existing?.coverPath,
        actor,
        canOverrideOwner: isPublisher,
      },
      async ({ coverPath }) => {
        doc.coverPath = coverPath;
        await saveNews(doc);
      },
    );
    await upsertSearchDoc(newsToSearchDoc(doc, now), `news_${doc.id}`);
    await writeAudit({
      actor,
      action: existing
        ? input.status === "published" && existing.status !== "published"
          ? "news.publish"
          : "news.update"
        : input.status === "published"
          ? "news.publish"
          : "news.create",
      targetType: "news",
      targetId: doc.id,
      targetLabel: doc.title,
      ...(coverChange !== "unchanged" ? { diff: { cover: coverChange } } : {}),
      ...(await requestMeta()),
    });
    if (input.status === "published" && (!existing || existing.status !== "published")) {
      await emitBroadcastNotification({
        targetRooms: audienceToRoleRooms(doc.audience),
        excludeUid: actor.uid,
        type: "news.published",
        category: "news",
        title: doc.kind === "notice" ? `Notice: ${doc.title}` : doc.title,
        body: doc.excerpt?.trim() || "A new department update has been published.",
        href: `/portal/news/${doc.slug}`,
        actorName: actor.displayName,
        dedupeKey: `news:publish:${doc.id}`,
      });
    }
    const affectsPublic = input.status === "published" || existing?.status === "published";
    invalidateNews({
      slug: doc.slug,
      affectsPublic,
      affectsPinned: affectsPublic && (doc.pinned || Boolean(existing?.pinned)),
    });
    return { id: doc.id, slug: doc.slug };
  });
}

export async function setNewsStatusAction(raw: unknown) {
  return safeAction("news.setStatus", async () => {
    const actor = await requirePermission("news:publish");
    const { id, status } = z.object({ id: z.string().min(1), status: publishStatus }).parse(raw);
    const n = await getNews(id);
    if (!n) throw new AppError("not-found", "Article");
    const now = new Date().toISOString();
    const next: News = {
      ...n,
      status,
      updatedAt: now,
      publishedAt: status === "published" ? (n.publishedAt ?? now) : n.publishedAt,
    };
    await saveNews(next);
    await upsertSearchDoc(newsToSearchDoc(next, now), `news_${id}`);
    await writeAudit({
      actor,
      action:
        status === "published"
          ? "news.publish"
          : status === "archived"
            ? "news.archive"
            : "news.unpublish",
      targetType: "news",
      targetId: id,
      targetLabel: n.title,
      ...(await requestMeta()),
    });
    if (status === "published" && n.status !== "published") {
      await emitBroadcastNotification({
        targetRooms: audienceToRoleRooms(next.audience),
        excludeUid: actor.uid,
        type: "news.published",
        category: "news",
        title: next.kind === "notice" ? `Notice: ${next.title}` : next.title,
        body: next.excerpt?.trim() || "A new department update has been published.",
        href: `/portal/news/${next.slug}`,
        actorName: actor.displayName,
        dedupeKey: `news:publish:${next.id}`,
      });
    }
    invalidateNews({
      slug: n.slug,
      affectsPublic: status === "published" || n.status === "published",
      affectsPinned: (status === "published" || n.status === "published") && n.pinned,
    });
  });
}

export async function togglePinAction(raw: unknown) {
  return safeAction("news.pin", async () => {
    const actor = await requirePermission("news:publish");
    const { id, pinned } = z.object({ id: z.string().min(1), pinned: z.boolean() }).parse(raw);
    const n = await getNews(id);
    if (!n) throw new AppError("not-found", "Article");
    await saveNews({ ...n, pinned, updatedAt: new Date().toISOString() });
    await writeAudit({
      actor,
      action: pinned ? "news.pin" : "news.unpin",
      targetType: "news",
      targetId: id,
      targetLabel: n.title,
      ...(await requestMeta()),
    });
    invalidateNews({
      slug: n.slug,
      affectsPublic: n.status === "published",
      affectsPinned: n.status === "published",
    });
  });
}

export async function deleteNewsAction(raw: unknown) {
  return safeAction("news.delete", async () => {
    const actor = await requirePermission("news:delete");
    const { id } = z.object({ id: z.string().min(1) }).parse(raw);
    const n = await getNews(id);
    if (!n) throw new AppError("not-found", "Article");
    await deleteNews(id);
    await dropMediaObject(n.coverPath);
    await upsertSearchDoc(null, `news_${id}`);
    await writeAudit({
      actor,
      action: "news.delete",
      targetType: "news",
      targetId: id,
      targetLabel: n.title,
      ...(await requestMeta()),
    });
    invalidateNews({
      slug: n.slug,
      affectsPublic: n.status === "published",
      affectsPinned: n.status === "published" && n.pinned,
    });
  });
}
