import "server-only";

import {
  COLLECTIONS,
  type GalleryAlbum,
  type GalleryAlbumPublic,
  type GalleryPhoto,
  type GalleryPhotoPublic,
  type Page,
} from "@eee/schemas";

import { getDb, pageSpec, toPage, type OrderBy } from "@/lib/db";
import { resolveUrl } from "@/lib/storage";

const ORDER: OrderBy[] = [["takenAt", "desc"]];

async function col() {
  const db = await getDb();
  return db.collection<GalleryAlbum>(COLLECTIONS.galleryAlbums);
}

async function toAlbumPublic(a: GalleryAlbum): Promise<GalleryAlbumPublic> {
  const { tenantId: _t, createdBy: _c, coverPath, ...rest } = a;
  return { ...rest, coverUrl: await resolveUrl(coverPath) };
}

export async function listAlbums(params: {
  limit: number;
  cursor?: string | null;
  includeDrafts?: boolean;
}): Promise<Page<GalleryAlbumPublic>> {
  const c = await col();
  const where = params.includeDrafts ? [] : ([["status", "==", "published"]] as const);
  const rows = await c.query(
    pageSpec({ where: [...where], orderBy: ORDER }, params.limit, params.cursor),
  );
  const page = toPage(rows, params.limit, ORDER);
  return { ...page, items: await Promise.all(page.items.map(toAlbumPublic)) };
}

export async function getAlbumBySlug(slug: string): Promise<GalleryAlbum | null> {
  const rows = await (await col()).query({ where: [["slug", "==", slug]], limit: 1 });
  return rows[0] ?? null;
}

async function fetchRawPhotos(albumId: string, limit: number): Promise<GalleryPhoto[]> {
  const c = await col();
  return c.sub<GalleryPhoto>(albumId, "photos").query({ orderBy: [["order", "asc"]], limit });
}

async function resolvePhotoUrls(rows: GalleryPhoto[]): Promise<GalleryPhotoPublic[]> {
  return Promise.all(
    rows.map(async ({ path, ...rest }) => ({ ...rest, url: (await resolveUrl(path)) ?? "" })),
  );
}

export async function listPhotos(albumId: string, limit = 15): Promise<GalleryPhotoPublic[]> {
  return resolvePhotoUrls(await fetchRawPhotos(albumId, limit));
}

/** Landing carousel: photos from recent published albums, each tagged with album title/slug. */
export async function listLandingGallerySlides(opts?: {
  albumLimit?: number;
  photosPerAlbum?: number;
  slideLimit?: number;
}): Promise<
  Array<{
    id: string;
    url: string;
    caption: string | null;
    albumId: string;
    albumSlug: string;
    albumTitle: string;
  }>
> {
  const albumLimit = opts?.albumLimit ?? 6;
  const photosPerAlbum = opts?.photosPerAlbum ?? 15;
  const slideLimit = opts?.slideLimit ?? 18;
  const { items: albums } = await listAlbums({ limit: albumLimit });
  if (albums.length === 0) return [];

  const perAlbum = await Promise.all(
    albums.map(async (album) => {
      const photos = await listPhotos(album.id, photosPerAlbum);
      return photos
        .filter((p) => p.url)
        .map((p) => ({
          id: `${album.id}:${p.id}`,
          url: p.url,
          caption: p.caption,
          albumId: album.id,
          albumSlug: album.slug,
          albumTitle: album.title,
        }));
    }),
  );

  // Round-robin across albums so one large album does not dominate the strip.
  const queues = perAlbum.map((list) => [...list]);
  const slides: (typeof queues)[number] = [];
  while (slides.length < slideLimit && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      const next = q.shift();
      if (!next) continue;
      slides.push(next);
      if (slides.length >= slideLimit) break;
    }
  }
  return slides;
}

/**
 * List album photos alongside the id of whichever photo matches `coverPath`.
 * Comparing raw paths on the server avoids false negatives when V4 signed URLs
 * are generated with slightly different timestamps.
 */
export async function listPhotosForEditor(
  albumId: string,
  coverPath: string | null,
  limit = 15,
): Promise<{ photos: GalleryPhotoPublic[]; coverPhotoId: string | null }> {
  const rows = await fetchRawPhotos(albumId, limit);
  const coverPhotoId = coverPath ? (rows.find((r) => r.path === coverPath)?.id ?? null) : null;
  return { photos: await resolvePhotoUrls(rows), coverPhotoId };
}

export async function saveAlbum(a: GalleryAlbum) {
  await (await col()).set(a.id, a);
}
export async function deleteAlbum(id: string) {
  await (await col()).delete(id);
}
export async function getAlbum(id: string) {
  return (await col()).get(id);
}

/** Counts albums (capped query) so create can enforce the gallery album ceiling. */
export async function countAlbums(): Promise<number> {
  const rows = await (await col()).query({ limit: 50 });
  return rows.length;
}
