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
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group relative flex flex-col gap-4 overflow-hidden rounded-xl border p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      <span className="bg-accent text-accent-foreground flex size-10 items-center justify-center rounded-lg">
        <Icon name={area.icon} className="size-5" />
      </span>
      <div className="flex flex-col gap-1.5">
        <span className="group-hover:text-primary text-balance text-[17px] font-semibold leading-snug">
          {area.name}
        </span>
        {area.summary ? (
          <span className="text-muted-foreground line-clamp-3 text-sm">{area.summary}</span>
        ) : null}
      </div>
      <div className="mt-auto flex items-center justify-between pt-1">
        <span className="num text-muted-foreground text-xs">
          {area.memberCount} people · {area.paperCount} papers
        </span>
        <ArrowRight className="text-muted-foreground group-hover:text-primary size-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}
