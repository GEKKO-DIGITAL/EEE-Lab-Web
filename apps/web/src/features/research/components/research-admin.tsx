"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Pencil, Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { ResearchAreaPublic } from "@eee/schemas";

import { Icon as ResearchIcon, RESEARCH_ICONS } from "@/components/icons";
import { EmptyState } from "@/components/shared/empty-state";
import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveResearchAreaAction, toggleResearchAreaAction } from "@/features/research/actions";
import { applyFieldErrors } from "@/lib/forms";
import { cn } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Add a name").max(120),
  summary: z.string().trim().max(600),
  description: z.string().trim().max(20_000),
  icon: z.string().max(40),
  order: z.number().int().min(0).max(999),
  active: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function ResearchAdmin({ areas }: { areas: ResearchAreaPublic[] }) {
  const [editing, setEditing] = useState<ResearchAreaPublic | null | "new">(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const router = useRouter();

  async function toggle(area: ResearchAreaPublic, active: boolean) {
    if (togglingId) return;
    setTogglingId(area.id);
    try {
      const res = await toggleResearchAreaAction({ id: area.id, active });
      if (res.ok) {
        toast.success(active ? `${area.name} is now visible` : `${area.name} hidden`);
        router.refresh();
      } else toast.error(res.error.title, { description: res.error.description });
    } catch {
      toast.error("Could not update research area");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")} className="press">
          <Plus className="size-4" /> New research area
        </Button>
      </div>
      {areas.length === 0 ? (
        <EmptyState
          title="No research areas yet"
          description="Research areas group people, papers and projects on the public site."
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {areas.map((a) => (
              <div
                key={a.id}
                className={cn("flex items-center gap-3 px-4 py-3", !a.active && "opacity-60")}
              >
                <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                  <ResearchIcon name={a.icon} className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.name}</p>
                  <p className="num text-muted-foreground truncate text-xs">
                    {a.headName ? `Head: ${a.headName} · ` : ""}
                    {a.memberCount} people · {a.paperCount} papers · {a.projectCount} projects ·
                    order {a.order}
                  </p>
                </div>
                <Switch
                  checked={a.active}
                  disabled={togglingId === a.id}
                  onCheckedChange={(v) => void toggle(a, v)}
                  aria-label="Visible on site"
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setEditing(a)}
                  aria-label={`Edit ${a.name}`}
                >
                  <Pencil className="size-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {editing ? (
        <AreaDialog area={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function AreaDialog({ area, onClose }: { area: ResearchAreaPublic | null; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [head, setHead] = useState<PickedPerson[]>(
    area?.headPersonId && area.headName ? [{ id: area.headPersonId, name: area.headName }] : [],
  );
  const [cover, setCover] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: area?.coverUrl ?? null,
  });
  const [coverError, setCoverError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: area?.name ?? "",
      summary: area?.summary ?? "",
      description: area?.description ?? "",
      icon: area?.icon ?? "cpu",
      order: area?.order ?? 100,
      active: area?.active ?? true,
    },
  });

  function onSubmit(v: Values) {
    setCoverError(null);
    start(async () => {
      const res = await saveResearchAreaAction({
        id: area?.id,
        data: { ...v, headPersonId: head[0]?.id ?? null, coverMediaId: cover.mediaId },
      });
      if (res.ok) {
        toast.success(area ? "Research area updated" : "Research area created");
        router.refresh();
        onClose();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        if (res.error.fieldErrors?.cover) setCoverError(res.error.fieldErrors.cover);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
            <DialogHeader>
              <DialogTitle>{area ? `Edit ${area.name}` : "New research area"}</DialogTitle>
              <DialogDescription>
                Research areas appear on the public site and as filters across people, papers and
                projects.
              </DialogDescription>
            </DialogHeader>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Power Systems & Smart Grids" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="summary"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>One-line summary</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea rows={5} {...field} />
                  </FormControl>
                  <FormDescription>
                    Supports headings (#), bullet lists and **bold**.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-col gap-2">
              <FormLabel>Area head</FormLabel>
              <PersonPicker
                type="teacher"
                value={head}
                onChange={setHead}
                placeholder="Search faculty"
              />
            </div>
            <ImageUploadField
              kind="research-cover"
              value={cover}
              onChange={(next) => {
                setCoverError(null);
                setCover(next);
              }}
              error={coverError}
              disabled={pending}
              alt="Research area cover preview"
            />
            <div className="grid gap-5 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="icon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Icon</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {RESEARCH_ICONS.map((i) => (
                          <SelectItem key={i} value={i}>
                            <span className="inline-flex items-center gap-2">
                              <ResearchIcon name={i} className="size-4" /> {i}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="order"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Order</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        className="num"
                        min={0}
                        max={999}
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={Number.isFinite(field.value) ? field.value : ""}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="active"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-3 space-y-0 pt-7">
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                    <FormLabel className="font-normal">Visible</FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending} className="press">
                {pending ? <Loader2 className="size-4 animate-spin" /> : null}{" "}
                {area ? "Save" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
