"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Award, Coins, Loader2, Medal, Save, Sparkles, Trophy } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  ACHIEVEMENT_KIND_LABEL,
  achievementKind,
  type AchievementKind,
  type AchievementPublic,
  type PersonType,
} from "@eee/schemas";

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
import { saveAchievementAction } from "@/features/achievements/actions";
import { applyFieldErrors } from "@/lib/forms";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<AchievementKind, typeof Award> = {
  award: Award,
  grant: Coins,
  competition: Trophy,
  scholarship: Medal,
  recognition: Sparkles,
};

const DIRECTORY_SCOPES: { value: PersonType; label: string; placeholder: string }[] = [
  { value: "teacher", label: "Faculty", placeholder: "Search faculty by name" },
  { value: "student", label: "Students", placeholder: "Search students by name or ID" },
  { value: "alumni", label: "Alumni", placeholder: "Search alumni by name or ID" },
];

const schema = z.object({
  title: z.string().trim().min(3, "Add a title").max(200),
  kind: achievementKind,
  year: z.coerce.number<number>().int().min(1950).max(2100),
  awardedBy: z.string().trim().max(160),
  description: z.string().trim().max(600),
  amount: z
    .string()
    .trim()
    .regex(/^\d*(\.\d+)?$/, "Numbers only"),
  link: z.string().trim().url("Enter a full URL").or(z.literal("")),
  featured: z.boolean(),
  published: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function AchievementForm({
  item,
  backHref = "/portal/admin/achievements",
}: {
  item: AchievementPublic | null;
  backHref?: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [pickerType, setPickerType] = useState<PersonType>("teacher");
  const [recipients, setRecipients] = useState<PickedPerson[]>(
    item?.recipients.map((r) => ({ id: r.personId, name: r.name })) ?? [],
  );

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: item?.title ?? "",
      kind: item?.kind ?? "recognition",
      year: item?.year ?? new Date().getFullYear(),
      awardedBy: item?.awardedBy ?? "",
      description: item?.description ?? "",
      amount: item?.amount != null ? String(item.amount) : "",
      link: item?.link ?? "",
      featured: item?.featured ?? false,
      published: item ? item.status === "published" : true,
    },
  });

  const activeScope = DIRECTORY_SCOPES.find((s) => s.value === pickerType) ?? DIRECTORY_SCOPES[0]!;

  function onSubmit(v: Values) {
    start(async () => {
      const res = await saveAchievementAction({
        id: item?.id ?? null,
        status: v.published ? "published" : "draft",
        data: {
          title: v.title,
          kind: v.kind,
          year: v.year,
          awardedBy: v.awardedBy,
          description: v.description,
          amount: v.amount ? Number(v.amount) : null,
          link: v.link,
          featured: v.featured,
          recipientIds: recipients.map((r) => r.id),
        },
      });
      if (res.ok) {
        toast.success(item ? "Achievement updated" : "Achievement added");
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "achievements"] }),
          qc.invalidateQueries({ queryKey: ["search"] }),
        ]);
        router.push(backHref);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <Fieldset
          title="Achievement details"
          description="Shown on /achievements, recipient profiles, and optionally on the landing page."
        >
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input
                    className="w-full"
                    placeholder="Stanford–Elsevier Top 2% Scientists List (2026)"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid items-start gap-4 sm:grid-cols-3 sm:gap-5">
            <FormField
              control={form.control}
              name="kind"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Category</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {achievementKind.options.map((k) => {
                        const IconCmp = KIND_ICON[k];
                        return (
                          <SelectItem key={k} value={k}>
                            <span className="inline-flex items-center gap-2">
                              <IconCmp className="size-4" />
                              {ACHIEVEMENT_KIND_LABEL[k]}
                            </span>
                          </SelectItem>
                        );
                      })}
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
                <FormItem className="min-w-0">
                  <FormLabel>Year</FormLabel>
                  <FormControl>
                    <Input type="number" className="num w-full" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Amount (BDT)</FormLabel>
                  <FormControl>
                    <Input
                      inputMode="decimal"
                      className="num w-full"
                      placeholder="Optional (grants)"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="awardedBy"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Awarded by / organization</FormLabel>
                <FormControl>
                  <Input
                    className="w-full"
                    placeholder="Stanford University & Elsevier, IEEE Bangladesh Section, etc."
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
                <FormLabel>Summary</FormLabel>
                <FormControl>
                  <Textarea
                    className="w-full"
                    rows={4}
                    placeholder="Short description of the award, grant, scholarship, or milestone."
                    {...field}
                  />
                </FormControl>
                <FormDescription className="text-xs">Up to 600 characters.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="link"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Reference link (optional)</FormLabel>
                <FormControl>
                  <Input
                    type="url"
                    className="w-full"
                    placeholder="https://example.org/announcement"
                    {...field}
                  />
                </FormControl>
                <FormDescription className="text-xs">
                  Official announcement, patent record, or ranking URL.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Fieldset>

        <Fieldset
          title="Recipients"
          description="Optional. Link faculty, students, or alumni so this achievement also appears on their profiles."
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FormLabel>Directory section</FormLabel>
              <div
                role="tablist"
                aria-label="Filter recipient directory"
                className="bg-muted/70 inline-flex rounded-lg border p-0.5"
              >
                {DIRECTORY_SCOPES.map((scope) => {
                  const active = scope.value === pickerType;
                  return (
                    <button
                      key={scope.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPickerType(scope.value)}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {scope.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <PersonPicker
              type={pickerType}
              value={recipients}
              onChange={setRecipients}
              multiple
              max={12}
              placeholder={activeScope.placeholder}
              disabled={pending}
            />
            <p className="text-muted-foreground text-xs">
              Switch tabs to add people from Faculty, Students, and Alumni together (up to 12).
              Leave empty for lab-wide milestones.
            </p>
          </div>
        </Fieldset>

        <Fieldset
          title="Visibility & placement"
          description="Control whether this record is live and highlighted on the homepage."
        >
          <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
            <FormField
              control={form.control}
              name="published"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-4 rounded-lg border px-4 py-3">
                  <div className="min-w-0">
                    <FormLabel className="cursor-pointer">Published</FormLabel>
                    <FormDescription className="text-xs">
                      Visible on /achievements and linked member profiles.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="featured"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between gap-4 rounded-lg border px-4 py-3">
                  <div className="min-w-0">
                    <FormLabel className="cursor-pointer">Feature on landing page</FormLabel>
                    <FormDescription className="text-xs">
                      Up to three featured achievements appear in the homepage showcase.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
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
            {item ? "Save changes" : "Add achievement"}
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
