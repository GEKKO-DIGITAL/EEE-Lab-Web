"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import {
  COLLECTIONS,
  GALLERY_MAX_ALBUMS,
  GALLERY_MAX_PHOTOS_PER_ALBUM,
  galleryAlbumInput,
  mediaIdSchema,
  publishStatus,
  type GalleryAlbum,
  type GalleryPhoto,
} from "@eee/schemas";

import { writeAudit } from "@/features/audit/audit.repo";
import { CACHE_TAGS } from "@/features/site/site.repo";
import { requirePermission, requestMeta } from "@/lib/auth/guards";
import { getDb, inc } from "@/lib/db";
import { AppError, blocked } from "@/lib/errors/app-error";
import { safeAction } from "@/lib/errors/action-result";
import { newId, slugWithSuffix } from "@/lib/ids";
import { dropMediaObject, withUploadedMedia } from "@/lib/media/commit";

import { countAlbums, deleteAlbum, getAlbum, saveAlbum } from "./gallery.repo";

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
    if (existing) {
      // Patch only editable fields: `photoCount` and `coverPath` are owned by the photo
      // actions, and rewriting the whole document would clobber a concurrent upload.
      const db = await getDb();
      await db.collection<GalleryAlbum>(COLLECTIONS.galleryAlbums).update(existing.id, {
        title: album.title,
        description: album.description,
        takenAt: album.takenAt,
        status: album.status,
        updatedAt: now,
      });
    } else {
      const albumCount = await countAlbums();
      if (albumCount >= GALLERY_MAX_ALBUMS) {
        throw blocked(
          `The gallery holds up to ${GALLERY_MAX_ALBUMS} albums. Delete an album before creating another.`,
        );
      }
      await saveAlbum(album);
    }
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

/** Photos must be uploaded through `/api/uploads/image?kind=gallery-photo` (compressed to ≤ 4 MB WebP). */
export async function addPhotoAction(raw: unknown) {
  return safeAction("gallery.addPhoto", async () => {
    const actor = await requirePermission("gallery:manage");
    const input = z
      .object({
        albumId,
        mediaId: mediaIdSchema,
        caption: z.string().trim().max(300).optional(),
      })
      .strict()
      .parse(raw);
    const now = new Date().toISOString();
    const photoId = newId();
    const db = await getDb();
    const albums = db.collection<GalleryAlbum>(COLLECTIONS.galleryAlbums);
    const photos = albums.sub<GalleryPhoto>(input.albumId, "photos");

    const updatedAlbum = await withUploadedMedia(
      {
        kind: "gallery-photo",
        mediaId: input.mediaId,
        actor,
        canOverrideOwner: true,
      },
      async (claimed) =>
        db.transaction(async (tx) => {
          const fresh = await tx.get(albums, input.albumId);
          if (!fresh) throw new AppError("not-found", "Album");
          if (fresh.photoCount >= GALLERY_MAX_PHOTOS_PER_ALBUM) {
            throw blocked(
              `Albums hold up to ${GALLERY_MAX_PHOTOS_PER_ALBUM} photos. Remove one before adding another.`,
            );
          }
          const photo: GalleryPhoto = {
            id: photoId,
            path: claimed.path,
            caption: blank(input.caption),
            width: claimed.width,
            height: claimed.height,
            order: fresh.photoCount,
            createdAt: now,
          };
          tx.set(photos, photo.id, photo);
          tx.update(albums, fresh.id, {
            photoCount: inc(1),
            ...(fresh.coverPath ? {} : { coverPath: photo.path }),
            updatedAt: now,
          });
          return fresh;
        }),
    );
    await writeAudit({
      actor,
      action: "gallery.add-photo",
      targetType: "album",
      targetId: updatedAlbum.id,
      targetLabel: updatedAlbum.title,
      ...(await requestMeta()),
    });
    invalidate(updatedAlbum.slug);
    return { id: photoId };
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
    if (input.cover) {
      // Patch only the cover so a concurrent photo upload's count is never overwritten.
      const db = await getDb();
      await db
        .collection<GalleryAlbum>(COLLECTIONS.galleryAlbums)
        .update(album.id, { coverPath: photo.path, updatedAt: new Date().toISOString() });
    }
    invalidate(album.slug);
  });
}

export async function reorderPhotosAction(raw: unknown) {
  return safeAction("gallery.reorder", async () => {
    await requirePermission("gallery:manage");
    const { albumId: id, order } = z
      .object({
        albumId,
        order: z.array(z.string().min(1)).max(GALLERY_MAX_PHOTOS_PER_ALBUM),
      })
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
    const db = await getDb();
    const albums = db.collection<GalleryAlbum>(COLLECTIONS.galleryAlbums);
    const photos = await photosOf(id);
    const photo = await photos.get(photoId);
    if (!photo) return;
    // Pick the successor cover before the transaction (queries are not allowed inside it).
    const successor = (await photos.query({ orderBy: [["order", "asc"]], limit: 2 })).find(
      (p) => p.id !== photoId,
    );
    const now = new Date().toISOString();
    await db.transaction(async (tx) => {
      const fresh = await tx.get(albums, id);
      if (!fresh) throw new AppError("not-found", "Album");
      tx.delete(photos, photoId);
      tx.update(albums, id, {
        photoCount: inc(-1),
        ...(fresh.coverPath === photo.path ? { coverPath: successor?.path ?? null } : {}),
        updatedAt: now,
      });
    });
    await dropMediaObject(photo.path);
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
    // Drop every stored object before removing the album doc (Supabase + Firestore).
    for (const p of await photos.query({ limit: GALLERY_MAX_PHOTOS_PER_ALBUM + 5 })) {
      await photos.delete(p.id);
      await dropMediaObject(p.path);
    }
    await dropMediaObject(album.coverPath);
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
