import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Shows the whole image (never cropped) inside a fixed-ratio box. Posters and portrait
 * notices sit on a blurred, enlarged copy of themselves, so the box has no empty bars and
 * cards in a grid keep the same height.
 */
export function FullCoverImage({
  src,
  alt = "",
  sizes,
  className,
}: {
  src: string;
  alt?: string;
  sizes: string;
  className?: string;
}) {
  return (
    <div className={cn("bg-surface-2 relative w-full overflow-hidden", className)}>
      <Image
        src={src}
        alt=""
        aria-hidden
        fill
        sizes={sizes}
        className="scale-110 object-cover opacity-60 blur-xl saturate-150"
      />
      <Image src={src} alt={alt} fill sizes={sizes} className="object-contain" />
    </div>
  );
}
