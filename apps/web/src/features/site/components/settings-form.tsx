"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { CollaborationScope, SiteSettings } from "@eee/schemas";

import { FormSection } from "@/components/shared/form-section";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { saveSettingsAction } from "@/features/site/actions";
import { applyFieldErrors } from "@/lib/forms";

const url = z.string().trim().url("Enter a full URL").or(z.literal(""));
const partnerLines = z
  .string()
  .trim()
  .max(4000)
  .refine(
    (v) => parsePartners(v).every((p) => !p.url || /^https?:\/\//.test(p.url)),
    "Each link must start with http:// or https://",
  );
const schema = z.object({
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(20),
  tagline: z.string().trim().max(160),
  heroTitle: z.string().trim().max(160),
  heroSubtitle: z.string().trim().max(400),
  contactEmail: z.string().trim().email("Enter a valid email"),
  contactPhone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  social: z.object({ facebook: url, linkedin: url, youtube: url, twitter: url }),
  aboutTitle: z.string().trim().max(160),
  aboutBody: z.string().trim().max(2000),
  aboutEstablished: z.string().trim().max(20),
  aboutTools: z.string().trim().max(1000),
  partnersNational: partnerLines,
  partnersInternational: partnerLines,
  features: z.object({
    publicSignUp: z.boolean(),
    opportunities: z.boolean(),
    gallery: z.boolean(),
    projectsShowcase: z.boolean(),
  }),
});
type Values = z.infer<typeof schema>;

/** One partner per line: "Name" or "Name | https://link". */
function parsePartners(v: string): Array<{ name: string; url: string }> {
  return v
    .split(/\r?\n/)
    .map((line) => line.split("|").map((s) => s.trim()))
    .filter(([name]) => Boolean(name))
    .map(([name, url]) => ({ name: name!, url: url ?? "" }));
}

/** Saved partners of one scope back as editable lines. Unscoped (older) entries are international. */
function partnerText(partners: SiteSettings["partners"] | undefined, scope: CollaborationScope) {
  return (partners ?? [])
    .filter((p) => (p.scope ?? "international") === scope)
    .map((p) => (p.url ? `${p.name} | ${p.url}` : p.name))
    .join(String.fromCharCode(10));
}

const FEATURES: Array<{ key: keyof Values["features"]; label: string; hint: string }> = [
  {
    key: "publicSignUp",
    label: "Public sign-up",
    hint: "Let students and alumni request accounts from the sign-in page.",
  },
  {
    key: "opportunities",
    label: "Opportunities board",
    hint: "Jobs, internships and scholarships inside the portal.",
  },
  { key: "gallery", label: "Gallery", hint: "Photo albums on the public site." },
  {
    key: "projectsShowcase",
    label: "Projects showcase",
    hint: "Published student projects and theses.",
  },
];

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: settings.name,
      shortName: settings.shortName,
      tagline: settings.tagline,
      heroTitle: settings.heroTitle,
      heroSubtitle: settings.heroSubtitle,
      contactEmail: settings.contactEmail,
      contactPhone: settings.contactPhone,
      address: settings.address,
      social: {
        facebook: settings.social.facebook ?? "",
        linkedin: settings.social.linkedin ?? "",
        youtube: settings.social.youtube ?? "",
        twitter: settings.social.twitter ?? "",
      },
      aboutTitle: settings.about?.title ?? "",
      aboutBody: settings.about?.body ?? "",
      aboutEstablished: settings.about?.established ?? "",
      aboutTools: (settings.about?.tools ?? []).join(", "),
      partnersNational: partnerText(settings.partners, "national"),
      partnersInternational: partnerText(settings.partners, "international"),
      features: { ...settings.features },
    },
  });

  function onSubmit(v: Values) {
    start(async () => {
      const {
        aboutTitle,
        aboutBody,
        aboutEstablished,
        aboutTools,
        partnersNational,
        partnersInternational,
        ...rest
      } = v;
      const res = await saveSettingsAction({
        ...rest,
        about: {
          title: aboutTitle,
          body: aboutBody,
          established: aboutEstablished,
          tools: aboutTools
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
        partners: [
          ...parsePartners(partnersNational).map((p) => ({ ...p, scope: "national" as const })),
          ...parsePartners(partnersInternational).map((p) => ({
            ...p,
            scope: "international" as const,
          })),
        ],
      });
      if (res.ok) {
        toast.success("Settings saved", {
          description: "The public site updates within a few seconds.",
        });
        form.reset(v);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  const text = (
    name: Exclude<keyof Values, "social" | "features"> | `social.${keyof Values["social"]}`,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
    hint?: string,
  ) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              {...props}
              {...field}
              value={typeof field.value === "string" ? field.value : ""}
            />
          </FormControl>
          {hint ? <FormDescription>{hint}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <FormSection title="Identity" description="Shown in the header, footer and page titles.">
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="sm:col-span-2">{text("name", "Department name")}</div>
            {text("shortName", "Short name", { maxLength: 20 })}
          </div>
          {text("tagline", "Tagline")}
        </FormSection>
        <FormSection title="Landing page" description="The first thing visitors read.">
          {text("heroTitle", "Headline")}
          <FormField
            control={form.control}
            name="heroSubtitle"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Sub-headline</FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </FormSection>
        <FormSection
          title="About the lab"
          description="Home page block under the hero. Hidden until the text is filled in."
        >
          <div className="grid gap-5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              {text("aboutTitle", "Heading", {
                placeholder: "Computing materials, training researchers",
              })}
            </div>
            {text("aboutEstablished", "Established (year)", {
              className: "num",
              placeholder: "2019",
            })}
          </div>
          <FormField
            control={form.control}
            name="aboutBody"
            render={({ field }) => (
              <FormItem>
                <FormLabel>About text</FormLabel>
                <FormControl>
                  <Textarea
                    rows={5}
                    placeholder="What the lab does, its mission and approach."
                    {...field}
                  />
                </FormControl>
                <FormDescription>A blank line starts a new paragraph.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          {text(
            "aboutTools",
            "Methods and tools",
            { placeholder: "DFT, VASP, Quantum ESPRESSO, LAMMPS" },
            "Comma-separated. Shown as tags.",
          )}
        </FormSection>
        <FormSection
          title="Research collaborations"
          description="Universities, research institutions, laboratories and individual researchers the lab works with. Shown on the home page in two parts, national and international."
        >
          <div className="grid gap-5 lg:grid-cols-2">
            {(
              [
                ["partnersNational", "National", "University of Chittagong | https://cu.ac.bd"],
                [
                  "partnersInternational",
                  "International",
                  "University of Yamanashi, Japan | https://www.yamanashi.ac.jp",
                ],
              ] as const
            ).map(([name, label, example]) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{label} collaborators</FormLabel>
                    <FormControl>
                      <Textarea rows={5} placeholder={example} {...field} />
                    </FormControl>
                    <FormDescription>One per line: Name, or Name | https://link</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
        </FormSection>
        <FormSection title="Contact">
          <div className="grid gap-5 sm:grid-cols-2">
            {text("contactEmail", "Email", { type: "email" })}
            {text("contactPhone", "Phone", { className: "num" })}
          </div>
          {text("address", "Address")}
        </FormSection>
        <FormSection title="Social links" description="Leave blank to hide an icon.">
          <div className="grid gap-5 sm:grid-cols-2">
            {text("social.facebook", "Facebook", { type: "url", placeholder: "https://" })}
            {text("social.linkedin", "LinkedIn", { type: "url", placeholder: "https://" })}
            {text("social.youtube", "YouTube", { type: "url", placeholder: "https://" })}
            {text("social.twitter", "X / Twitter", { type: "url", placeholder: "https://" })}
          </div>
        </FormSection>
        <FormSection title="Features" description="Turn whole sections on or off without a deploy.">
          <div className="divide-y">
            {FEATURES.map((f) => (
              <FormField
                key={f.key}
                control={form.control}
                name={`features.${f.key}`}
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4 py-3">
                    <div>
                      <FormLabel>{f.label}</FormLabel>
                      <FormDescription>{f.hint}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />
            ))}
          </div>
        </FormSection>
        <div className="flex justify-end">
          <Button type="submit" disabled={pending || !form.formState.isDirty} className="press">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            Save settings
          </Button>
        </div>
      </form>
    </Form>
  );
}
