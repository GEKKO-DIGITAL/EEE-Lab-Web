"use client";

import { useState } from "react";
import Image from "next/image";

import { ProfileIcon, profileKindOf, type ProfileKind } from "@/components/eee/profile-icon";
import { cn } from "@/lib/utils";

export type Photo = { photoPath?: string | null; type?: string; fullName?: string };

function isDisplayablePhotoSrc(src: string | null | undefined): src is string {
  if (!src) return false;
  return src.startsWith("/") || /^https?:\/\//i.test(src);
}

function needsUnoptimized(src: string): boolean {
  return (
    src.startsWith("/api/media/") ||
    src.includes("supabase.co") ||
    src.startsWith("https://storage.googleapis.com/")
  );
}

/**
 * Shows a person's photo when one is set, otherwise the profile glyph.
 * DTOs resolve storage paths to `/api/media/…` (demo) or public/signed URLs.
 * Unresolved storage keys or broken image URLs fall back cleanly to the glyph.
 */
export function PersonPhotoImage({
  person,
  kind,
  size,
  fill = false,
  rounded = "rounded-full",
  sizes = "160px",
  className,
}: {
  person: Photo;
  kind?: ProfileKind;
  size?: "xs" | "sm" | "md" | "lg";
  fill?: boolean;
  rounded?: string;
  sizes?: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const k = kind ?? profileKindOf(person.type ?? "student");
  const src = person.photoPath;
  if (!isDisplayablePhotoSrc(src) || failedSrc === src) {
    return <ProfileIcon kind={k} size={size} fill={fill} rounded={rounded} className={className} />;
  }
  const box = { xs: "size-6", sm: "size-8", md: "size-10", lg: "size-14" }[size ?? "sm"];
  return (
    <span
      className={cn(
        "bg-surface-2 relative block shrink-0 overflow-hidden",
        fill ? "absolute inset-0" : box,
        rounded,
        className,
      )}
    >
      <Image
        src={src}
        alt={person.fullName ?? "Profile photo"}
        fill
        sizes={sizes}
        unoptimized={needsUnoptimized(src)}
        onError={() => setFailedSrc(src)}
        className="ease-out-quart object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
      />
    </span>
  );
}
