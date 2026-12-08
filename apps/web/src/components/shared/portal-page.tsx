import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { MaterialsWatermark } from "@/components/eee/materials-watermark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Compact header used across portal screens. */
export function PortalPageHeader({
  title,
  description,
  action,
  backHref,
  backLabel = "Back",
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** When set, shows a back control above the title. */
  backHref?: string;
  backLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative isolate flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        !backHref && "sm:items-end",
        className,
      )}
    >
      <MaterialsWatermark className="-top-8 right-0 hidden h-[calc(100%+4rem)] max-h-44 w-auto md:block" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {backHref ? (
          <Button variant="ghost" size="sm" className="-ml-2 mb-0.5 w-fit gap-1.5 px-2" asChild>
            <Link href={backHref}>
              <ArrowLeft className="size-4 shrink-0" />
              <span className="truncate">{backLabel}</span>
            </Link>
          </Button>
        ) : null}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description ? (
          <p className="text-muted-foreground max-w-2xl text-pretty text-sm">{description}</p>
        ) : null}
      </div>
      {action ? (
        <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto sm:justify-end">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function PortalSection({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-muted-foreground text-sm font-semibold uppercase tracking-wide">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
