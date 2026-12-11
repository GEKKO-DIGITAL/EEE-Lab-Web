"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { ResearchAreaPublic } from "@eee/schemas";

import { Icon as ResearchIcon, RESEARCH_ICONS } from "@/components/icons";
import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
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
import { saveResearchAreaAction } from "@/features/research/actions";
import { applyFieldErrors } from "@/lib/forms";

const schema = z.object({
  name: z.string().trim().min(2, "Add a name").max(120),
  summary: z.string().trim().max(600),
  description: z.string().trim().max(20_000),
  icon: z.string().max(40),
  active: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function ResearchAreaForm({
  area,
  backHref = "/portal/admin/research-areas",
}: {
  area: ResearchAreaPublic | null;
  backHref?: string;
}) {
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
      icon: area?.icon ?? "flask-conical",
      active: area?.active ?? true,
    },
  });

  function onSubmit(v: Values) {
    setCoverError(null);
    start(async () => {
      const res = await saveResearchAreaAction({
        id: area?.id,
        data: {
          ...v,
          headPersonId: head[0]?.id ?? null,
          coverMediaId: cover.mediaId,
        },
      });
      if (res.ok) {
        toast.success(area ? "Research area updated" : "Research area created");
        router.push(backHref);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        if (res.error.fieldErrors?.cover) setCoverError(res.error.fieldErrors.cover);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <Fieldset
          title="Details"
          description="Name, summary, and full description shown on /research."
        >
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Name</FormLabel>
                <FormControl>
                  <Input className="w-full" placeholder="Perovskite solar cells" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="summary"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>One-line summary</FormLabel>
                <FormControl>
                  <Input
                    className="w-full"
                    placeholder="Device simulation of lead-free and halide perovskite solar cells."
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea className="w-full" rows={7} {...field} />
                </FormControl>
                <FormDescription className="text-xs">
                  Supports headings (#), bullet lists and **bold**.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Fieldset>

        <Fieldset
          title="Media & leadership"
          description="Optional 16:9 cover artwork and faculty coordinator."
        >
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
          <div className="flex min-w-0 flex-col gap-2">
            <FormLabel>Area head (optional)</FormLabel>
            <PersonPicker
              type="teacher"
              value={head}
              onChange={setHead}
              placeholder="Search faculty"
            />
          </div>
        </Fieldset>

        <Fieldset
          title="Display & visibility"
          description="Choose an icon and whether this area is visible on the public site."
        >
          <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
            <FormField
              control={form.control}
              name="icon"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Icon</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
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
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="active"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  {/* Same label + 36px control as the Icon select beside it, so both boxes line up. */}
                  <FormLabel>Visibility</FormLabel>
                  <label className="border-input shadow-xs dark:bg-input/30 flex h-9 cursor-pointer items-center justify-between gap-3 rounded-md border px-3 text-sm">
                    <span className="truncate">Visible on site</span>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </label>
                  <FormDescription className="text-xs">
                    Hidden areas stay linked to papers but don&apos;t appear on /research.
                  </FormDescription>
                </FormItem>
              )}
            />
          </div>
        </Fieldset>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <Button type="button" variant="ghost" className="w-full sm:w-auto" asChild>
            <Link href={backHref}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={pending} className="press w-full sm:w-auto">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            {area ? "Save changes" : "Create research area"}
          </Button>
        </div>
      </form>
    </Form>
  );
}

function Fieldset({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="bg-card grid gap-4 rounded-xl border p-4 sm:gap-5 sm:p-5 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
      <legend className="sr-only">{title}</legend>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">{children}</div>
    </fieldset>
  );
}
