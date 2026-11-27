"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import {
  COLLECTIONS,
  galleryAlbumInput,
  publishStatus,
  type GalleryAlbum,
  type GalleryPhoto,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb } from "@/lib/db";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";

import { deleteAlbum, getAlbum, saveAlbum } from "./gallery.repo";

const blank = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
const albumId = z.string().min(1);

function invalidate(slug?: string) {
  revalidateTag(CACHE_TAGS.gallery);
  revalidatePath("/gallery");
  if (slug) revalidatePath(`/gallery/${slug}`);
  revalidatePath("/portal/admin/gallery");
}

async function photosOf(id: string) {
  const db = await getDb();
  return db.collection<GalleryAlbum>(COLLECTIONS.galleryAlbums).sub<GalleryPhoto>(id, "photos");
}

export async function saveAlbumAction(raw: unknown) {
  return safeAction("gallery.saveAlbum", async () => {
    const actor = await requirePermission("gallery:manage");
    const { id, status, data } = z
      .object({ id: albumId.nullable().optional(), status: publishStatus, data: galleryAlbumInput })
      .parse(raw);
    const existing = id ? await getAlbum(id) : null;
    if (id && !existing) throw new AppError("not-found", "Album");
    const now = new Date().toISOString();
    const album: GalleryAlbum = {
      id: existing?.id ?? newId(),
      tenantId: existing?.tenantId ?? "eee",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      createdBy: existing?.createdBy ?? actor.uid,
      slug: existing?.slug ?? slugWithSuffix(data.title),
      title: data.title.trim(),
      description: blank(data.description),
      coverPath: existing?.coverPath ?? null,
      takenAt: data.takenAt ?? null,
      photoCount: existing?.photoCount ?? 0,
      status,
    };
    await saveAlbum(album);
    await writeAudit({
      actor,
      action: existing ? "gallery.update" : "gallery.create",
      targetType: "album",
      targetId: album.id,
      targetLabel: album.title,
      ...(await requestMeta()),
    });
    invalidate(album.slug);
    return { id: album.id };
  });
}

/** Photos are referenced by URL/path here; direct uploads go through signed URLs (see lib/storage). */
export async function addPhotoAction(raw: unknown) {
  return safeAction("gallery.addPhoto", async () => {
    const actor = await requirePermission("gallery:manage");
    const input = z
      .object({
        albumId,
        path: z.string().trim().min(1).max(2000),
        caption: z.string().trim().max(300).optional(),
        width: z.coerce.number().int().min(1).max(20000).default(1600),
        height: z.coerce.number().int().min(1).max(20000).default(1067),
      })
      .parse(raw);
    const album = await getAlbum(input.albumId);
    if (!album) throw new AppError("not-found", "Album");
    if (album.photoCount >= 200)
      throw blocked("Albums hold up to 200 photos. Start a new album for more.");
    if (!/^https:\/\//.test(input.path) && !/^gallery\//.test(input.path))
      throw new AppError("validation", undefined, {
        fieldErrors: { path: "Use an https:// image link or an uploaded file path." },
      });
    const now = new Date().toISOString();
    const photo: GalleryPhoto = {
      id: newId(),
      path: input.path,
      caption: blank(input.caption),
      width: input.width,
      height: input.height,
      order: album.photoCount,
      createdAt: now,
    };
    await (await photosOf(album.id)).set(photo.id, photo);
    await saveAlbum({
      ...album,
      photoCount: album.photoCount + 1,
      coverPath: album.coverPath ?? photo.path,
      updatedAt: now,
    });
    await writeAudit({
      actor,
      action: "gallery.add-photo",
      targetType: "album",
      targetId: album.id,
      targetLabel: album.title,
      ...(await requestMeta()),
    });
    invalidate(album.slug);
    return { id: photo.id };
  });
}

export async function updatePhotoAction(raw: unknown) {
  return safeAction("gallery.updatePhoto", async () => {
    await requirePermission("gallery:manage");
    const input = z
      .object({
        albumId,
        photoId: z.string().min(1),
        caption: z.string().trim().max(300).optional(),
        order: z.number().int().min(0).optional(),
        cover: z.boolean().optional(),
      })
      .parse(raw);
    const album = await getAlbum(input.albumId);
    if (!album) throw new AppError("not-found", "Album");
    const photos = await photosOf(album.id);
    const photo = await photos.get(input.photoId);
    if (!photo) throw new AppError("not-found", "Photo");
    const patch: Partial<GalleryPhoto> = {};
    if (input.caption !== undefined) patch.caption = blank(input.caption);
    if (input.order !== undefined) patch.order = input.order;
    if (Object.keys(patch).length) await photos.update(photo.id, patch);
    if (input.cover)
      await saveAlbum({ ...album, coverPath: photo.path, updatedAt: new Date().toISOString() });
    invalidate(album.slug);
  });
}

export async function reorderPhotosAction(raw: unknown) {
  return safeAction("gallery.reorder", async () => {
    await requirePermission("gallery:manage");
    const { albumId: id, order } = z
      .object({ albumId, order: z.array(z.string().min(1)).max(200) })
      .parse(raw);
    const album = await getAlbum(id);
    if (!album) throw new AppError("not-found", "Album");
    const photos = await photosOf(id);
    await Promise.all(order.map((pid, i) => photos.update(pid, { order: i })));
    invalidate(album.slug);
  });
}

export async function removePhotoAction(raw: unknown) {
  return safeAction("gallery.removePhoto", async () => {
    const actor = await requirePermission("gallery:manage");
    const { albumId: id, photoId } = z.object({ albumId, photoId: z.string().min(1) }).parse(raw);
    const album = await getAlbum(id);
    if (!album) throw new AppError("not-found", "Album");
    const photos = await photosOf(id);
    const photo = await photos.get(photoId);
    if (!photo) return;
    await photos.delete(photoId);
    const remaining = await photos.query({ orderBy: [["order", "asc"]], limit: 1 });
    await saveAlbum({
      ...album,
      photoCount: Math.max(0, album.photoCount - 1),
      coverPath: album.coverPath === photo.path ? (remaining[0]?.path ?? null) : album.coverPath,
      updatedAt: new Date().toISOString(),
    });
    await writeAudit({
      actor,
      action: "gallery.remove-photo",
      targetType: "album",
      targetId: album.id,
      targetLabel: album.title,
      ...(await requestMeta()),
    });
    invalidate(album.slug);
  });
}

export async function deleteAlbumAction(raw: unknown) {
  return safeAction("gallery.deleteAlbum", async () => {
    const actor = await requirePermission("gallery:manage");
    const { id } = z.object({ id: albumId }).parse(raw);
    const album = await getAlbum(id);
    if (!album) throw new AppError("not-found", "Album");
    const photos = await photosOf(id);
    for (const p of await photos.query({ limit: 500 })) await photos.delete(p.id);
    await deleteAlbum(id);
    await writeAudit({
      actor,
      action: "gallery.delete",
      targetType: "album",
      targetId: id,
      targetLabel: album.title,
      ...(await requestMeta()),
    });
    invalidate(album.slug);
  });
}
