"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  ISI_QUARTILE_LABEL,
  isiQuartile,
  PAPER_QUARTILE_LABEL,
  PAPER_TYPE_LABEL,
  paperQuartile,
  paperType,
  type IsiQuartile,
  type Paper,
  type PaperQuartile,
  type ResearchAreaPublic,
} from "@eee/schemas";

import { FieldAlert } from "@/components/ui/field-alert";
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
import { savePaperAction } from "@/features/papers/actions";
import type { DoiLookupMetadata } from "@/features/papers/doi-parser";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

import { AuthorsEditor, newAuthor, type AuthorRow } from "./authors-editor";
import { DoiLookupBar } from "./doi-lookup-bar";

function normalizeNameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/** Match a DOI author name against the logged-in member's name so we auto-link them in place. */
function matchesSelfAuthor(doiAuthorName: string, selfName: string): boolean {
  const a = normalizeNameTokens(doiAuthorName);
  const b = normalizeNameTokens(selfName);
  if (a.length === 0 || b.length === 0) return false;
  if (a.join(" ") === b.join(" ")) return true;
  const lastA = a[a.length - 1]!;
  const lastB = b[b.length - 1]!;
  if (lastA !== lastB) return false;
  const setB = new Set(b);
  return a.some((tok) => tok !== lastA && setB.has(tok));
}

const schema = z.object({
  title: z.string().trim().min(3, "Add the paper title").max(300),
  year: z.coerce.number<number>().int().min(1950).max(2100),
  venue: z.string().trim().max(200),
  type: paperType,
  quartile: z.enum(["none", ...paperQuartile.options]),
  isiQuartile: z.enum(["none", ...isiQuartile.options]),
  doi: z.string().trim().max(120),
  externalUrl: z.string().trim().url("Enter a full URL").max(500).or(z.literal("")),
  abstract: z.string().trim().max(20_000),
  tags: z.string().trim().max(600),
  featured: z.boolean(),
  mrslAffiliated: z.boolean(),
});
type Values = z.infer<typeof schema>;

export function PaperForm({
  paper,
  areas,
  self,
  canPublish,
  canFeature = false,
  backHref,
}: {
  paper: Paper | null;
  areas: ResearchAreaPublic[];
  /** Pre-fill the teacher as first author on a new paper. */
  self?: { id: string; name: string } | null;
  canPublish: boolean;
  canFeature?: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [authors, setAuthors] = useState<AuthorRow[]>(
    paper
      ? paper.authors.map((a) =>
          newAuthor({ personId: a.personId ?? null, name: a.name, corresponding: a.corresponding }),
        )
      : self
        ? [newAuthor({ personId: self.id, name: self.name, corresponding: true })]
        : [],
  );
  const [areaIds, setAreaIds] = useState<string[]>(paper?.researchAreaIds ?? []);
  const [authorsError, setAuthorsError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: paper?.title ?? "",
      year: paper?.year ?? new Date().getFullYear(),
      venue: paper?.venue ?? "",
      type: paper?.type ?? "journal",
      quartile: paper?.quartile ?? "none",
      isiQuartile: paper?.isiQuartile ?? "none",
      doi: paper?.doi ?? "",
      externalUrl: paper?.externalUrl ?? "",
      abstract: paper?.abstract ?? "",
      tags: paper?.tags.join(", ") ?? "",
      featured: paper?.featured ?? false,
      mrslAffiliated: paper ? paper.mrslAffiliated !== false : true,
    },
  });

  const [pendingStatus, setPendingStatus] = useState<"draft" | "review" | "published" | null>(null);

  function handleDoiApply(meta: DoiLookupMetadata) {
    if (meta.title) form.setValue("title", meta.title, { shouldDirty: true, shouldValidate: true });
    if (meta.year) form.setValue("year", meta.year, { shouldDirty: true, shouldValidate: true });
    if (meta.venue) form.setValue("venue", meta.venue, { shouldDirty: true });
    if (meta.type) form.setValue("type", meta.type, { shouldDirty: true });
    if (meta.quartile) form.setValue("quartile", meta.quartile, { shouldDirty: true });
    if (meta.isiQuartile) form.setValue("isiQuartile", meta.isiQuartile, { shouldDirty: true });
    if (meta.doi) form.setValue("doi", meta.doi, { shouldDirty: true });
    if (meta.externalUrl) form.setValue("externalUrl", meta.externalUrl, { shouldDirty: true });
    if (meta.abstract) form.setValue("abstract", meta.abstract, { shouldDirty: true });

    if (meta.authors.length > 0) {
      let selfLinked = false;
      const imported = meta.authors.map((rawName) => {
        if (self && !selfLinked && matchesSelfAuthor(rawName, self.name)) {
          selfLinked = true;
          return newAuthor({ personId: self.id, name: self.name });
        }
        return newAuthor({ name: rawName });
      });
      setAuthors(imported);
      setAuthorsError(null);
    }
  }

  function submit(status: "draft" | "review" | "published") {
    return form.handleSubmit((v) => {
      if (pending) return;
      if (authors.length === 0) return setAuthorsError("Add at least one author.");
      setAuthorsError(null);
      setPendingStatus(status);
      start(async () => {
        try {
          const res = await savePaperAction({
            id: paper?.id ?? null,
            status,
            data: {
              title: v.title,
              year: v.year,
              venue: v.venue,
              type: v.type,
              quartile: v.quartile === "none" ? null : (v.quartile as PaperQuartile),
              isiQuartile: v.isiQuartile === "none" ? null : (v.isiQuartile as IsiQuartile),
              doi: v.doi,
              externalUrl: v.externalUrl,
              abstract: v.abstract,
              authors: authors.map((a) => ({
                personId: a.personId,
                name: a.name,
                external: !a.personId,
                corresponding: a.corresponding,
              })),
              researchAreaIds: areaIds,
              tags: v.tags
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
                .slice(0, 12),
              featured: canFeature ? v.featured : (paper?.featured ?? false),
              mrslAffiliated: v.mrslAffiliated,
            },
          });
          if (res.ok) {
            toast.success(
              status === "published"
                ? "Paper published"
                : status === "review"
                  ? "Submitted for admin review"
                  : "Saved as draft",
            );
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["admin", "table", "papers"] }),
              qc.invalidateQueries({ queryKey: keys.papers.all }),
              qc.invalidateQueries({ queryKey: ["search"] }),
            ]);
            router.push(backHref);
            router.refresh();
          } else {
            applyFieldErrors(form, res.error.fieldErrors);
            toast.error(res.error.title, { description: res.error.description });
          }
        } catch {
          toast.error("Could not save paper", { description: "Please try again." });
        } finally {
          setPendingStatus(null);
        }
      });
    })();
  }

  return (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-8" noValidate>
        <DoiLookupBar
          excludePaperId={paper?.id ?? null}
          initialValue={paper?.doi ?? ""}
          disabled={pending}
          onApply={handleDoiApply}
        />
        <Section title="Publication">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
                      {paperType.options.map((t) => (
                        <SelectItem key={t} value={t}>
                          {PAPER_TYPE_LABEL[t]}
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
              name="isiQuartile"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ISI quartile</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">None / Not in ISI</SelectItem>
                      {isiQuartile.options.map((q) => (
                        <SelectItem key={q} value={q}>
                          {ISI_QUARTILE_LABEL[q]}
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
              name="quartile"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Scopus quartile</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">None / Not in Scopus</SelectItem>
                      {paperQuartile.options.map((q) => (
                        <SelectItem key={q} value={q}>
                          {PAPER_QUARTILE_LABEL[q]}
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
                    <Input type="number" inputMode="numeric" className="num" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="venue"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-4">
                  <FormLabel>Venue</FormLabel>
                  <FormControl>
                    <Input placeholder="IEEE Transactions on …" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="doi"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>DOI</FormLabel>
                  <FormControl>
                    <Input placeholder="10.1109/…" className="num" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="externalUrl"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Publisher link</FormLabel>
                  <FormControl>
                    <Input type="url" placeholder="https://" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="abstract"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Abstract</FormLabel>
                <FormControl>
                  <Textarea rows={7} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </Section>

        <Section title="Authors">
          <AuthorsEditor value={authors} onChange={setAuthors} disabled={pending} />
          {authorsError ? <FieldAlert tone="warning">{authorsError}</FieldAlert> : null}
          <p className="text-muted-foreground text-xs">
            Tagged MRSL members receive a notification and can add the paper to their profile
            anytime. Once published, their names link directly to their MRSL profiles.
          </p>
        </Section>

        <Section title="Classification">
          <div className="flex flex-col gap-2">
            <FormLabel>Research areas</FormLabel>
            {areas.length > 0 ? (
              <ul className="grid gap-2 sm:grid-cols-2">
                {areas.map((a) => {
                  const checked = areaIds.includes(a.id);
                  return (
                    <li key={a.id}>
                      <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                        <Checkbox
                          checked={checked}
                          disabled={pending || (!checked && areaIds.length >= 6)}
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
            ) : (
              <p className="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs">
                No active research areas yet.
                {canFeature ? (
                  <>
                    {" "}
                    <Link
                      href="/portal/admin/research-areas"
                      className="text-primary font-medium hover:underline"
                    >
                      Manage research areas
                    </Link>{" "}
                    to tag publications here.
                  </>
                ) : null}
              </p>
            )}
          </div>
          <FormField
            control={form.control}
            name="tags"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Keywords</FormLabel>
                <FormControl>
                  <Input placeholder="microgrid, MPC, inverter" {...field} />
                </FormControl>
                <FormDescription>Comma-separated, up to 12.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="mrslAffiliated"
            render={({ field }) => (
              <FormItem className="flex flex-row items-start gap-2.5 space-y-0 rounded-lg border p-3.5">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    disabled={pending}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <div className="flex flex-col gap-0.5 leading-none">
                  <FormLabel className="cursor-pointer font-medium">MRSL affiliated</FormLabel>
                  <FormDescription className="text-xs">
                    Include this paper in the public MRSL Publications section (/papers). Leave
                    unchecked if it should only appear on author profiles.
                  </FormDescription>
                </div>
              </FormItem>
            )}
          />
          {canFeature ? (
            <FormField
              control={form.control}
              name="featured"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(v) => field.onChange(v === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">Feature on the landing page</FormLabel>
                </FormItem>
              )}
            />
          ) : null}
        </Section>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push(backHref)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => submit("draft")}
            disabled={pending}
          >
            {pending && pendingStatus === "draft" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}{" "}
            Save draft
          </Button>
          {canPublish ? (
            <Button
              type="button"
              onClick={() => submit("published")}
              disabled={pending}
              className="press"
            >
              {pending && pendingStatus === "published" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}{" "}
              {paper?.status === "published"
                ? "Save & keep published"
                : paper?.status === "review"
                  ? "Approve & publish"
                  : "Publish"}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => submit("review")}
              disabled={pending}
              className="press"
            >
              {pending && pendingStatus === "review" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}{" "}
              {paper?.status === "review" || paper?.status === "published"
                ? "Resubmit for review"
                : "Submit for review"}
            </Button>
          )}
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
