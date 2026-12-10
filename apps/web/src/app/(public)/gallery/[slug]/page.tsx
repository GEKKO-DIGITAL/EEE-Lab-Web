import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Container } from "@/components/shared/page-header";
import { PhotoGrid } from "@/features/gallery/components/photo-grid";
import { getAlbumBySlug, listPhotos } from "@/features/gallery/gallery.repo";
import { formatDate } from "@/lib/format";

export const revalidate = 1800;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getAlbumBySlug(slug);
  if (!a || a.status !== "published") notFound();
  return { title: a.title, description: a.description ?? undefined };
}

export default async function AlbumPage({ params }: Props) {
  const { slug } = await params;
  const album = await getAlbumBySlug(slug);
  if (!album || album.status !== "published") notFound();
  const photos = await listPhotos(album.id);
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <Link
        href="/gallery"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Gallery
      </Link>
      <header className="flex flex-col gap-2">
        <span className="eyebrow">
          {album.takenAt ? formatDate(album.takenAt) : "Album"} · {photos.length} photos
        </span>
        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          {album.title}
        </h1>
        {album.description ? (
          <p className="text-muted-foreground max-w-2xl text-pretty text-lg">{album.description}</p>
        ) : null}
      </header>
      <PhotoGrid photos={photos} />
    </Container>
  );
}
