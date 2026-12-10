import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { ResearchAreaPublic } from "@eee/schemas";

import { Icon } from "@/components/icons";
import { cn } from "@/lib/utils";

export function ResearchCard({
  area,
  className,
}: {
  area: ResearchAreaPublic;
  className?: string;
}) {
  return (
    <Link
      href={`/research/${area.slug}`}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group relative flex h-full flex-col overflow-hidden rounded-xl border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      {area.coverUrl ? (
        <div className="bg-muted relative aspect-[16/9] w-full overflow-hidden border-b">
          {/* Resolved server-side URL (static asset, signed Storage, or demo media route). */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={area.coverUrl}
            alt={area.name}
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
          />
          <span className="bg-background/90 text-foreground shadow-xs absolute bottom-3 left-3 flex size-9 items-center justify-center rounded-lg border backdrop-blur-sm">
            <Icon name={area.icon} className="size-4" />
          </span>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col gap-3 p-5">
        {!area.coverUrl ? (
          <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-lg">
            <Icon name={area.icon} className="size-5" />
          </span>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <span className="font-display group-hover:text-primary text-balance text-[17px] font-semibold leading-snug transition-colors">
            {area.name}
          </span>
          {area.summary ? (
            <span className="text-muted-foreground line-clamp-3 text-sm leading-relaxed">
              {area.summary}
            </span>
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="num text-muted-foreground text-xs">
            {area.memberCount} people · {area.paperCount} papers
          </span>
          <ArrowRight className="text-muted-foreground group-hover:text-primary size-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}
