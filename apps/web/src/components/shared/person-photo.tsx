import Image from "next/image";

import { ProfileIcon, profileKindOf, type ProfileKind } from "@/components/eee/profile-icon";
import { cn } from "@/lib/utils";

type Photo = { photoPath?: string | null; type: string; fullName: string };

/**
 * Shows a person's photo when one is set, otherwise the profile glyph. A path that starts with "/"
 * is a file shipped in /public (the seeded profiles); anything else is a storage path that the
 * upload flow will resolve later, so it falls back to the glyph for now.
 */
export function PersonPhoto({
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
  const k = kind ?? profileKindOf(person.type);
  const src = person.photoPath;
  const isRenderable = Boolean(src && (src.startsWith("/") || src.startsWith("https://")));
  if (!isRenderable || !src) {
    return <ProfileIcon kind={k} size={size} fill={fill} rounded={rounded} className={className} />;
  }
  const box = { xs: "size-6", sm: "size-8", md: "size-10", lg: "size-14" }[size ?? "sm"];
  const unoptimized =
    src.startsWith("/api/media/") || src.startsWith("https://storage.googleapis.com/");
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
        alt={person.fullName}
        fill
        sizes={sizes}
        unoptimized={unoptimized}
        className="ease-out-quart object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
      />
    </span>
  );
}
