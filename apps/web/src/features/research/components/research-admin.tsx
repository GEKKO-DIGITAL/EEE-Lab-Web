"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import type { ResearchAreaPublic } from "@eee/schemas";

import { Icon as ResearchIcon } from "@/components/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { reorderResearchAreasAction, toggleResearchAreaAction } from "@/features/research/actions";
import { cn } from "@/lib/utils";

export function ResearchAdmin({ areas }: { areas: ResearchAreaPublic[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const router = useRouter();

  async function toggle(area: ResearchAreaPublic, active: boolean) {
    if (busyId) return;
    setBusyId(area.id);
    try {
      const res = await toggleResearchAreaAction({ id: area.id, active });
      if (res.ok) {
        toast.success(active ? `${area.name} is now visible` : `${area.name} hidden`);
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not update research area");
    } finally {
      setBusyId(null);
    }
  }

  async function move(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (busyId || target < 0 || target >= areas.length) return;
    const item = areas[index]!;
    setBusyId(item.id);
    try {
      const next = [...areas];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      const res = await reorderResearchAreasAction({ orderedIds: next.map((a) => a.id) });
      if (res.ok) {
        router.refresh();
      } else {
        toast.error(res.error.title, { description: res.error.description });
      }
    } catch {
      toast.error("Could not reorder research areas");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button asChild className="press w-full sm:w-auto">
          <Link href="/portal/admin/research-areas/new">
            <Plus className="size-4" /> New research area
          </Link>
        </Button>
      </div>
      {areas.length === 0 ? (
        <EmptyState
          title="No research areas yet"
          description="Research areas group people, papers and projects on the public site."
          action={
            <Button asChild size="sm" className="press">
              <Link href="/portal/admin/research-areas/new">
                <Plus className="size-4" /> Create first research area
              </Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {areas.map((a, index) => (
              <div
                key={a.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap",
                  !a.active && "opacity-60",
                )}
              >
                {a.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.coverUrl}
                    alt=""
                    className="h-10 w-16 shrink-0 rounded-md border object-cover"
                  />
                ) : (
                  <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                    <ResearchIcon name={a.icon} className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/portal/admin/research-areas/${a.id}/edit`}
                    className="hover:text-primary block truncate font-medium transition-colors"
                  >
                    {a.name}
                  </Link>
                  <p className="num text-muted-foreground truncate text-xs">
                    {a.headName ? `Head: ${a.headName} · ` : ""}
                    {a.memberCount} people · {a.paperCount} papers · {a.projectCount} projects
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={busyId !== null || index === 0}
                    onClick={() => void move(index, -1)}
                    aria-label={`Move ${a.name} up`}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={busyId !== null || index === areas.length - 1}
                    onClick={() => void move(index, 1)}
                    aria-label={`Move ${a.name} down`}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Switch
                    checked={a.active}
                    disabled={busyId !== null}
                    onCheckedChange={(v) => void toggle(a, v)}
                    aria-label={`Toggle visibility for ${a.name}`}
                  />
                  <Button variant="ghost" size="icon-sm" asChild aria-label={`Edit ${a.name}`}>
                    <Link href={`/portal/admin/research-areas/${a.id}/edit`}>
                      <Pencil className="size-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
