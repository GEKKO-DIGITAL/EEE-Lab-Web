import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { JsonLd } from "@/components/shared/json-ld";
import { Container } from "@/components/shared/page-header";
import { PhotoGrid } from "@/features/gallery/components/photo-grid";
import { getAlbumBySlug, listPhotos } from "@/features/gallery/gallery.repo";
import { formatDate } from "@/lib/format";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { resolveUrl } from "@/lib/storage";

export const revalidate = 3600;

// Rendered on first visit, then served from the ISR cache (no build-time Firestore reads).
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = await getAlbumBySlug(slug);
  if (!a || a.status !== "published") notFound();
  const coverUrl = await resolveUrl(a.coverPath).catch(() => null);
  return buildPageMetadata({
    title: a.title,
    description:
      a.description ??
      `${a.title} photo album from the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.`,
    path: `/gallery/${a.slug}`,
    image: coverUrl,
  });
}

export default async function AlbumPage({ params }: Props) {
  const { slug } = await params;
  const album = await getAlbumBySlug(slug);
  if (!album || album.status !== "published") notFound();
  const photos = await listPhotos(album.id);
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Gallery", path: "/gallery" },
          { name: album.title, path: `/gallery/${album.slug}` },
        ])}
      />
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
