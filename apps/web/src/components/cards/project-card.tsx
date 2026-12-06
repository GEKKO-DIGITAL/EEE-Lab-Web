import Image from "next/image";
import Link from "next/link";

import type { ProjectPublic } from "@eee/schemas";

import { Badge } from "@/components/ui/badge";
import { joinNames } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ProjectCard({
  project,
  className,
  href,
}: {
  project: ProjectPublic;
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href ?? `/projects/${project.slug}`}
      className={cn(
        "reveal glow-card bg-card ease-out-quart hover:border-foreground/20 group flex flex-col overflow-hidden rounded-xl border transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md",
        className,
      )}
    >
      <div className="bg-surface-2 relative aspect-[16/10] w-full">
        {project.coverUrl ? (
          <Image
            src={project.coverUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover"
          />
        ) : (
          <div className="dotted-slot absolute inset-0 flex items-end p-4">
            <span className="num text-primary/30 text-4xl font-semibold">{project.year}</span>
          </div>
        )}
        <Badge
          variant="secondary"
          className="num absolute left-3 top-3 rounded px-1.5 text-[10px] uppercase tracking-wider"
        >
          {project.type}
        </Badge>
      </div>
      <div className="flex flex-col gap-1.5 p-4">
        <span className="group-hover:text-primary line-clamp-2 text-balance text-[15px] font-semibold leading-snug">
          {project.title}
        </span>
        <span className="text-muted-foreground truncate text-[13px]">
          {joinNames(
            project.students.map((s) => s.name),
            2,
          )}
        </span>
        {project.supervisor ? (
          <span className="text-muted-foreground/80 truncate text-xs">
            Supervised by {project.supervisor.name}
          </span>
        ) : null}
      </div>
    </Link>
  );
}
