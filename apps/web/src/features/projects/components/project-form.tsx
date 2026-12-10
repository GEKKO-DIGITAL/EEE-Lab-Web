"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { projectType, type Project, type ResearchAreaPublic } from "@eee/schemas";

import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Textarea } from "@/components/ui/textarea";
import { saveProjectAction } from "@/features/projects/actions";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const optionalUrl = z
  .string()
  .trim()
  .url("Enter a full URL, including https://")
  .max(500)
  .or(z.literal(""));
const schema = z.object({
  title: z.string().trim().min(3, "Give the project a title").max(200),
  type: projectType,
  year: z.number().int().min(1950).max(2100),
  summary: z.string().trim().max(600, "Keep the summary under 600 characters"),
  abstract: z.string().trim().max(20_000),
  tags: z.string().trim().max(600),
  repoUrl: optionalUrl,
  demoUrl: optionalUrl,
});
type Values = z.infer<typeof schema>;

const TYPE_LABEL: Record<Project["type"], string> = {
  project: "Project",
  thesis: "Thesis",
  capstone: "Capstone",
};

export function ProjectForm({
  project,
  initialCoverUrl,
  self,
  initialStudents,
  initialSupervisor,
  areas,
}: {
  project: Project | null;
  initialCoverUrl?: string | null;
  self: PickedPerson;
  initialStudents: PickedPerson[];
  initialSupervisor: PickedPerson | null;
  areas: ResearchAreaPublic[];
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [cover, setCover] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: initialCoverUrl ?? null,
  });
  const [coverError, setCoverError] = useState<string | null>(null);
  const [students, setStudents] = useState<PickedPerson[]>(
    initialStudents.length ? initialStudents : [self],
  );
  const [supervisor, setSupervisor] = useState<PickedPerson[]>(
    initialSupervisor ? [initialSupervisor] : [],
  );
  const [areaIds, setAreaIds] = useState<string[]>(project?.researchAreaIds ?? []);
  const [peopleError, setPeopleError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: project?.title ?? "",
      type: project?.type ?? "project",
      year: project?.year ?? new Date().getFullYear(),
      summary: project?.summary ?? "",
      abstract: project?.abstract ?? "",
      tags: project?.tags.join(", ") ?? "",
      repoUrl: project?.repoUrl ?? "",
      demoUrl: project?.demoUrl ?? "",
    },
  });

  function onSubmit(v: Values) {
    setPeopleError(null);
    setCoverError(null);
    start(async () => {
      const res = await saveProjectAction({
        id: project?.id ?? null,
        data: {
          title: v.title,
          type: v.type,
          year: v.year,
          summary: v.summary,
          abstract: v.abstract,
          studentIds: students.map((s) => s.id),
          supervisorId: supervisor[0]?.id ?? null,
          researchAreaIds: areaIds,
          tags: v.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 12),
          repoUrl: v.repoUrl,
          demoUrl: v.demoUrl,
          coverMediaId: cover.mediaId,
        },
      });
      if (res.ok) {
        toast.success(project ? "Project saved" : "Draft created", {
          description: project
            ? undefined
            : "Add an abstract and a supervisor, then submit for review.",
        });
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "projects"] }),
          qc.invalidateQueries({ queryKey: keys.projects.all }),
        ]);
        router.push(`/portal/projects/${res.data.id}`);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        const pe = res.error.fieldErrors?.studentIds ?? res.error.fieldErrors?.supervisorId;
        if (pe) setPeopleError(pe);
        if (res.error.fieldErrors?.cover) setCoverError(res.error.fieldErrors.cover);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-8" noValidate>
        <Section title="Basics">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Low-cost PV hot-spot detector using thermal imaging"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {projectType.options.map((t) => (
                        <SelectItem key={t} value={t}>
                          {TYPE_LABEL[t]}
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
              name="year"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Year</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      className="num"
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={Number.isFinite(field.value) ? field.value : ""}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="summary"
            render={({ field }) => (
              <FormItem>
                <FormLabel>One-line summary</FormLabel>
                <FormControl>
                  <Input placeholder="What it does, in one sentence" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="abstract"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Abstract</FormLabel>
                <FormControl>
                  <Textarea rows={8} {...field} />
                </FormControl>
                <FormDescription>
                  Required before submitting for review. Separate paragraphs with a blank line.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <ImageUploadField
            kind="project-cover"
            value={cover}
            onChange={(next) => {
              setCoverError(null);
              setCover(next);
            }}
            error={coverError}
            disabled={pending}
            alt="Project cover preview"
          />
        </Section>

        <Section title="People">
          <div className="flex flex-col gap-2">
            <FormLabel>Students</FormLabel>
            <PersonPicker
              type="student"
              multiple
              max={6}
              value={students}
              onChange={setStudents}
              lockedIds={[self.id]}
              disabled={pending}
            />
            <p className="text-muted-foreground text-xs">
              Up to six teammates. You're always included.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <FormLabel>Supervisor</FormLabel>
            <PersonPicker
              type="teacher"
              value={supervisor}
              onChange={setSupervisor}
              placeholder="Search faculty by name"
              disabled={pending}
            />
            <p className="text-muted-foreground text-xs">
              Your supervisor reviews and approves the project before it's published.
            </p>
          </div>
          {peopleError ? <p className="text-destructive text-sm">{peopleError}</p> : null}
        </Section>

        <Section title="Classification">
          <div className="flex flex-col gap-2">
            <FormLabel>Research areas</FormLabel>
            {areas.length > 0 ? (
              <>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {areas.map((a) => {
                    const checked = areaIds.includes(a.id);
                    return (
                      <li key={a.id}>
                        <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                          <Checkbox
                            checked={checked}
                            disabled={pending || (!checked && areaIds.length >= 4)}
                            onCheckedChange={(v) =>
                              setAreaIds((prev) =>
                                v ? [...prev, a.id] : prev.filter((x) => x !== a.id),
                              )
                            }
                          />
                          {a.name}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-muted-foreground text-xs">Up to four.</p>
              </>
            ) : (
              <p className="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs">
                No active research areas configured yet.
              </p>
            )}
          </div>
          <FormField
            control={form.control}
            name="tags"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tags</FormLabel>
                <FormControl>
                  <Input placeholder="ESP32, LoRa, solar" {...field} />
                </FormControl>
                <FormDescription>Comma-separated, up to 12.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Section>

        <Section title="Links">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="repoUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Source code</FormLabel>
                  <FormControl>
                    <Input type="url" placeholder="https://github.com/…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="demoUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Demo or video</FormLabel>
                  <FormControl>
                    <Input type="url" placeholder="https://" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </Section>

        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending} className="press">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            {project ? "Save changes" : "Create draft"}
          </Button>
        </div>
      </form>
    </Form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-card flex flex-col gap-5 rounded-xl border p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}
