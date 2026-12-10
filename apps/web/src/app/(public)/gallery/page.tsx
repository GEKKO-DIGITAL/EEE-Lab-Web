import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Images } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Container, PageHeader } from "@/components/shared/page-header";
import { listAlbums } from "@/features/gallery/gallery.repo";
import { formatDate } from "@/lib/format";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Gallery",
  description:
    "Photo albums capturing conferences, seminars, research milestones, and life in the Materials Research and Simulation Lab (MRSL), Department of EEE, IIUC.",
  path: "/gallery",
});
export const revalidate = 1800;

export default async function GalleryPage() {
  const { items } = await listAlbums({ limit: 48 });
  return (
    <Container className="flex flex-col gap-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Life here"
        title="Gallery"
        description="Labs, events, field trips and celebrations through the years."
      />
      {items.length === 0 ? (
        <EmptyState icon={Images} title="No albums yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {items.map((a, i) => (
            <Link
              key={a.id}
              href={`/gallery/${a.slug}`}
              className="bg-card ease-out-quart hover:border-foreground/20 group flex flex-col gap-3 rounded-xl border p-3 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="bg-surface-2 relative aspect-[4/3] w-full overflow-hidden rounded-lg">
                {a.coverUrl ? (
                  <Image
                    src={a.coverUrl}
                    alt=""
                    fill
                    priority={i < 3}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="dotted-slot absolute inset-0" />
                )}
                <span className="num bg-background/85 absolute bottom-2 right-2 rounded px-1.5 py-0.5 text-[11px] font-medium backdrop-blur">
                  {a.photoCount} photos
                </span>
              </div>
              <div className="flex flex-col gap-0.5 px-1">
                <span className="group-hover:text-primary text-[15px] font-semibold leading-snug">
                  {a.title}
                </span>
                <span className="num text-muted-foreground text-xs">
                  {a.takenAt ? formatDate(a.takenAt) : ""}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Container>
  );
}
