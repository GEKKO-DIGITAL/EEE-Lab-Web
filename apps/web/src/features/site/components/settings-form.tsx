"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Globe, Linkedin, Loader2, RotateCcw, Save, Youtube } from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { siFacebook, siX } from "simple-icons";
import { toast } from "sonner";
import { z } from "zod";

import type { GuideResource, HardwareResource, SiteSettings, SoftwareResource } from "@eee/schemas";

import { Button } from "@/components/ui/button";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ProfileListTable } from "@/features/people/components/profile-list-table";
import { saveSettingsAction } from "@/features/site/actions";
import {
  CollaboratorsEditor,
  toPartnerDrafts,
  type PartnerDraft,
} from "@/features/site/components/collaborators-editor";
import {
  GuidesEditor,
  HardwareEditor,
  SoftwareEditor,
} from "@/features/site/components/resources-editor";
import { applyFieldErrors } from "@/lib/forms";

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    if (v === "") return true;
    if (!/^https?:\/\//i.test(v)) return false;
    try {
      new URL(v);
      return true;
    } catch {
      return false;
    }
  }, "Enter a full URL starting with https://");

const schema = z.object({
  name: z.string().trim().min(2, "Enter the lab or department name").max(120),
  shortName: z.string().trim().min(1, "Enter a short name").max(20),
  tagline: z.string().trim().max(160),
  heroTitle: z.string().trim().max(160),
  heroSubtitle: z.string().trim().max(400),
  contactEmail: z.string().trim().email("Enter a valid email"),
  contactPhone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  social: z.object({
    facebook: optionalHttpUrl,
    linkedin: optionalHttpUrl,
    youtube: optionalHttpUrl,
    twitter: optionalHttpUrl,
  }),
  aboutTitle: z.string().trim().max(160),
  aboutBody: z.string().trim().max(2000),
  aboutEstablished: z.string().trim().max(20),
  onboardingEnabled: z.boolean(),
  onboardingHeading: z.string().trim().max(160),
  onboardingSummary: z.string().trim().max(1000),
  resourcesIntro: z.string().trim().max(600),
  features: z.object({
    publicSignUp: z.boolean(),
    opportunities: z.boolean(),
    gallery: z.boolean(),
    projectsShowcase: z.boolean(),
  }),
});
type Values = z.infer<typeof schema>;

type SettingsTab = "general" | "about" | "resources" | "collaborations" | "contact" | "features";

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

function SimpleBrandIcon({ path, color }: { path: string; color?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 shrink-0"
      fill={color ?? "currentColor"}
    >
      <path d={path} />
    </svg>
  );
}

const SOCIAL_FIELDS: Array<{
  key: keyof Values["social"];
  label: string;
  placeholder: string;
  Icon: () => React.ReactNode;
}> = [
  {
    key: "facebook",
    label: "Facebook",
    placeholder: "https://www.facebook.com/…",
    Icon: () => <SimpleBrandIcon path={siFacebook.path} color="#0866FF" />,
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    placeholder: "https://www.linkedin.com/company/…",
    Icon: () => <Linkedin className="size-4 shrink-0 text-[#0A66C2]" aria-hidden="true" />,
  },
  {
    key: "youtube",
    label: "YouTube",
    placeholder: "https://www.youtube.com/@…",
    Icon: () => <Youtube className="size-4 shrink-0 text-[#FF0000]" aria-hidden="true" />,
  },
  {
    key: "twitter",
    label: "X / Twitter",
    placeholder: "https://x.com/…",
    Icon: () => <SimpleBrandIcon path={siX.path} />,
  },
];

function tabForSettingsField(field: string): SettingsTab {
  if (field.startsWith("about")) return "about";
  if (field.startsWith("onboarding") || field.startsWith("resources")) return "resources";
  if (field.startsWith("partners")) return "collaborations";
  if (
    field === "contactEmail" ||
    field === "contactPhone" ||
    field === "address" ||
    field === "social" ||
    field.startsWith("social.")
  ) {
    return "contact";
  }
  if (field === "features" || field.startsWith("features.")) return "features";
  return "general";
}

function firstSettingsFieldError(
  errors: FieldErrors<Values>,
): { field: string; message?: string } | null {
  for (const [key, err] of Object.entries(errors)) {
    if (!err) continue;
    if (
      typeof err === "object" &&
      "message" in err &&
      typeof err.message === "string" &&
      err.message
    ) {
      return { field: key, message: err.message };
    }
    if (typeof err === "object") {
      for (const nested of Object.values(err as Record<string, unknown>)) {
        if (
          nested &&
          typeof nested === "object" &&
          "message" in nested &&
          typeof (nested as { message?: unknown }).message === "string"
        ) {
          return { field: key, message: (nested as { message: string }).message };
        }
      }
    }
    return { field: key };
  }
  return null;
}

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tools, setTools] = useState<string[]>(settings.about?.tools ?? []);
  const [partners, setPartners] = useState<PartnerDraft[]>(() =>
    toPartnerDrafts(settings.partners),
  );
  const [onboardingSteps, setOnboardingSteps] = useState<string[]>(
    settings.onboarding?.steps ?? [],
  );
  const [onboardingPrereqs, setOnboardingPrereqs] = useState<string[]>(
    settings.onboarding?.prerequisites ?? [],
  );
  const [softwareItems, setSoftwareItems] = useState<SoftwareResource[]>(
    settings.resources?.software ?? [],
  );
  const [hardwareItems, setHardwareItems] = useState<HardwareResource[]>(
    settings.resources?.hardware ?? [],
  );
  const [guideItems, setGuideItems] = useState<GuideResource[]>(settings.resources?.guides ?? []);
  const [extraDirty, setExtraDirty] = useState(false);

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
      onboardingEnabled: settings.onboarding?.enabled ?? true,
      onboardingHeading: settings.onboarding?.heading ?? "",
      onboardingSummary: settings.onboarding?.summary ?? "",
      resourcesIntro: settings.resources?.intro ?? "",
      features: { ...settings.features },
    },
  });

  const formId = "site-settings-form";
  const isDirty = form.formState.isDirty || extraDirty;
  const partnerCount = partners.length;
  const tabTriggerClass =
    "data-[state=active]:text-primary after:bg-primary focus-visible:ring-0 flex-none rounded-none border-0 px-1.5 pb-3 pt-1 text-sm font-medium shadow-none after:bottom-0 after:h-[2px] focus-visible:border-transparent data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none";

  const tabOptions: Array<{ value: SettingsTab; label: string; badge?: number }> = [
    { value: "general", label: "General" },
    { value: "about", label: "About" },
    { value: "resources", label: "Resources & Onboarding" },
    { value: "collaborations", label: "Collaborations", badge: partnerCount || undefined },
    { value: "contact", label: "Contact & Social" },
    { value: "features", label: "Features" },
  ];

  function revertChanges() {
    form.reset();
    setTools([...(settings.about?.tools ?? [])]);
    setPartners(toPartnerDrafts(settings.partners));
    setOnboardingSteps([...(settings.onboarding?.steps ?? [])]);
    setOnboardingPrereqs([...(settings.onboarding?.prerequisites ?? [])]);
    setSoftwareItems([...(settings.resources?.software ?? [])]);
    setHardwareItems([...(settings.resources?.hardware ?? [])]);
    setGuideItems([...(settings.resources?.guides ?? [])]);
    setExtraDirty(false);
    setConfirmOpen(false);
    toast.success("Changes reverted", {
      description: "Unsaved site settings edits were discarded.",
    });
  }

  function onInvalid(errors: FieldErrors<Values>) {
    const first = firstSettingsFieldError(errors);
    if (first) {
      setActiveTab(tabForSettingsField(first.field));
    }
    toast.error("Please fix the highlighted fields", {
      description: first?.message ?? "Check the form fields and try saving again.",
    });
  }

  function onSubmit(v: Values) {
    start(async () => {
      const cleanTools = tools
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 24);
      const cleanPartners = partners
        .map((p) => ({
          name: p.name.trim(),
          url: p.url.trim(),
          scope: p.scope,
        }))
        .filter((p) => p.name.length > 0)
        .slice(0, 48);

      const cleanSteps = onboardingSteps
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
      const cleanPrereqs = onboardingPrereqs
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 16);

      const {
        aboutTitle,
        aboutBody,
        aboutEstablished,
        onboardingEnabled,
        onboardingHeading,
        onboardingSummary,
        resourcesIntro,
        ...rest
      } = v;
      const res = await saveSettingsAction({
        ...rest,
        about: {
          title: aboutTitle,
          body: aboutBody,
          established: aboutEstablished,
          tools: cleanTools,
        },
        partners: cleanPartners,
        onboarding: {
          enabled: onboardingEnabled,
          heading: onboardingHeading,
          summary: onboardingSummary,
          steps: cleanSteps,
          prerequisites: cleanPrereqs,
        },
        resources: {
          intro: resourcesIntro,
          software: softwareItems.slice(0, 32),
          hardware: hardwareItems.slice(0, 16),
          guides: guideItems.slice(0, 24),
        },
      });
      if (res.ok) {
        toast.success("Settings saved", {
          description: "The public site updates within a few seconds.",
        });
        form.reset(v);
        setTools(cleanTools);
        setPartners(toPartnerDrafts(cleanPartners));
        setOnboardingSteps(cleanSteps);
        setOnboardingPrereqs(cleanPrereqs);
        setExtraDirty(false);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        const firstServerField = res.error.fieldErrors
          ? Object.keys(res.error.fieldErrors)[0]
          : undefined;
        if (firstServerField) {
          setActiveTab(tabForSettingsField(firstServerField));
        }
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => setActiveTab(v as SettingsTab)}
      className="flex flex-col gap-6"
    >
      <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-14 z-20 -mx-4 border-b px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 2xl:-mx-14 2xl:px-14">
        <div className="py-3 md:hidden">
          <Label htmlFor="settings-section-select" className="sr-only">
            Settings section
          </Label>
          <Select value={activeTab} onValueChange={(v) => setActiveTab(v as SettingsTab)}>
            <SelectTrigger id="settings-section-select" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tabOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                  {typeof opt.badge === "number" ? ` (${opt.badge})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="border-border -mx-1 hidden overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none] md:block [&::-webkit-scrollbar]:hidden">
          <TabsList
            variant="line"
            className="h-auto w-max min-w-full justify-start gap-2 rounded-none p-0 sm:gap-5"
          >
            <TabsTrigger value="general" className={tabTriggerClass}>
              General
            </TabsTrigger>
            <TabsTrigger value="about" className={tabTriggerClass}>
              About
            </TabsTrigger>
            <TabsTrigger value="resources" className={tabTriggerClass}>
              Resources &amp; Onboarding
            </TabsTrigger>
            <TabsTrigger value="collaborations" className={tabTriggerClass}>
              <span>Collaborations</span>
              {partnerCount > 0 ? (
                <span className="num bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none">
                  {partnerCount}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="contact" className={tabTriggerClass}>
              Contact &amp; Social
            </TabsTrigger>
            <TabsTrigger value="features" className={tabTriggerClass}>
              Features
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex flex-col gap-2 pb-3 pt-1 sm:flex-row sm:items-center sm:justify-end sm:gap-3 md:pt-3">
          {isDirty ? (
            <span className="text-muted-foreground text-xs sm:mr-auto">Unsaved changes</span>
          ) : (
            <span className="text-muted-foreground text-xs sm:mr-auto">
              All tabs save together. Changes go live across the public site without a deploy.
            </span>
          )}
          {isDirty ? (
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              className="w-full sm:w-auto"
              onClick={revertChanges}
            >
              <RotateCcw className="size-4" /> Revert
            </Button>
          ) : null}
          <Button
            type="button"
            form={formId}
            disabled={pending || !isDirty}
            className="press w-full sm:w-auto"
            onClick={() => setConfirmOpen(true)}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            Save settings
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save site settings?</DialogTitle>
            <DialogDescription>
              Updated copy, collaborations, contact info, and feature flags will go live on the
              public site immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="press w-full sm:w-auto"
              disabled={pending}
              onClick={() => {
                setConfirmOpen(false);
                const formEl = document.getElementById(formId) as HTMLFormElement | null;
                formEl?.requestSubmit();
              }}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Form {...form}>
        <form
          id={formId}
          onSubmit={form.handleSubmit(onSubmit, onInvalid)}
          className="flex flex-col gap-6"
          noValidate
        >
          <TabsContent value="general" className="mt-0 flex flex-col gap-6">
            <Fieldset title="Identity" description="Shown in the header, footer and page titles.">
              <div className="grid items-start gap-4 sm:grid-cols-3 sm:gap-5">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="min-w-0 sm:col-span-2">
                      <FormLabel>Lab / Department name</FormLabel>
                      <FormControl>
                        <Input className="w-full" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="shortName"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Short name</FormLabel>
                      <FormControl>
                        <Input className="w-full" maxLength={20} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="tagline"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Tagline</FormLabel>
                    <FormControl>
                      <Input className="w-full" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Fieldset>

            <Fieldset
              title="Landing page hero"
              description="The headline and sub-headline visitors see first on the home page."
            >
              <FormField
                control={form.control}
                name="heroTitle"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Headline</FormLabel>
                    <FormControl>
                      <Input className="w-full" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="heroSubtitle"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Sub-headline</FormLabel>
                    <FormControl>
                      <Textarea className="w-full" rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Fieldset>
          </TabsContent>

          <TabsContent value="about" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="About the lab"
              description="Home page block under the hero. Hidden until About text is filled in."
            >
              <div className="grid items-start gap-4 sm:grid-cols-3 sm:gap-5">
                <FormField
                  control={form.control}
                  name="aboutTitle"
                  render={({ field }) => (
                    <FormItem className="min-w-0 sm:col-span-2">
                      <FormLabel>Heading</FormLabel>
                      <FormControl>
                        <Input
                          className="w-full"
                          placeholder="Advancing Materials Discovery Through Computational Simulation"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="aboutEstablished"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Established (year)</FormLabel>
                      <FormControl>
                        <Input className="num w-full" placeholder="2019" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="aboutBody"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>About text</FormLabel>
                    <FormControl>
                      <Textarea
                        className="w-full"
                        rows={7}
                        placeholder="What the lab does, its mission and research approach."
                        {...field}
                      />
                    </FormControl>
                    <FormDescription className="text-xs">
                      Up to 2,000 characters. Separate paragraphs with a blank line.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Fieldset>

            <Fieldset
              title="Methods & tools"
              description="Displayed as tags beside the About block on the home page."
            >
              <ProfileListTable
                label="Methods and tools"
                description="Up to 24 methods, simulation codes, or experimental tools (up to 40 characters each)."
                values={tools}
                onChange={(next) => {
                  setTools(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. Density Functional Theory (DFT)"
                addLabel="Add method or tool"
                max={24}
                maxLength={40}
                disabled={pending}
              />
            </Fieldset>
          </TabsContent>

          <TabsContent value="resources" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Student onboarding callout"
              description="Shown on /people/students to guide prospective EEE students on how to join a thesis team. Blank fields fall back to MRSL defaults."
            >
              <FormField
                control={form.control}
                name="onboardingEnabled"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between gap-4">
                    <div className="min-w-0">
                      <FormLabel className="cursor-pointer">Show onboarding guide</FormLabel>
                      <FormDescription className="text-xs">
                        Display the prospective student guide &amp; prerequisites card on
                        /people/students.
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
                name="onboardingHeading"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Heading (optional override)</FormLabel>
                    <FormControl>
                      <Input
                        className="w-full"
                        placeholder="How prospective EEE students join a thesis team"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="onboardingSummary"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Summary (optional override)</FormLabel>
                    <FormControl>
                      <Textarea
                        className="w-full"
                        rows={3}
                        placeholder="Brief explanation of how MRSL recruits thesis students."
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <ProfileListTable
                label="Application steps (optional override)"
                description="Up to 8 ordered steps. Leave empty to use the built-in MRSL defaults."
                values={onboardingSteps}
                onChange={(next) => {
                  setOnboardingSteps(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. Review our research areas and contact a supervisor"
                addLabel="Add step"
                max={8}
                maxLength={200}
                disabled={pending}
              />
              <ProfileListTable
                label="Helpful tools & prerequisites (optional override)"
                description="Up to 16 recommended skills or simulation tools. Leave empty for defaults."
                values={onboardingPrereqs}
                onChange={(next) => {
                  setOnboardingPrereqs(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. Density Functional Theory (DFT) basics"
                addLabel="Add prerequisite"
                max={16}
                maxLength={80}
                disabled={pending}
              />
            </Fieldset>

            <Fieldset
              title="Facilities & resources page (/resources)"
              description="Introductory copy, simulation codes, compute hardware specs, and shared lab guide links."
            >
              <FormField
                control={form.control}
                name="resourcesIntro"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Page intro (optional override)</FormLabel>
                    <FormControl>
                      <Textarea
                        className="w-full"
                        rows={3}
                        placeholder="Short overview of MRSL's computational infrastructure and shared guides."
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <SoftwareEditor
                items={softwareItems}
                onChange={(next) => {
                  setSoftwareItems(next);
                  setExtraDirty(true);
                }}
                disabled={pending}
              />
              <HardwareEditor
                items={hardwareItems}
                onChange={(next) => {
                  setHardwareItems(next);
                  setExtraDirty(true);
                }}
                disabled={pending}
              />
              <GuidesEditor
                items={guideItems}
                onChange={(next) => {
                  setGuideItems(next);
                  setExtraDirty(true);
                }}
                disabled={pending}
              />
            </Fieldset>
          </TabsContent>

          <TabsContent value="collaborations" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="National collaborators"
              description="Universities, institutes, and laboratories in Bangladesh."
            >
              <CollaboratorsEditor
                scope="national"
                partners={partners}
                totalCount={partnerCount}
                onChange={(next) => {
                  setPartners(next);
                  setExtraDirty(true);
                }}
                disabled={pending}
              />
            </Fieldset>

            <Fieldset
              title="International collaborators"
              description="Universities, laboratories, and research partners abroad."
            >
              <CollaboratorsEditor
                scope="international"
                partners={partners}
                totalCount={partnerCount}
                onChange={(next) => {
                  setPartners(next);
                  setExtraDirty(true);
                }}
                disabled={pending}
              />
            </Fieldset>
          </TabsContent>

          <TabsContent value="contact" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Contact details"
              description="Shown in the site footer and Contact page."
            >
              <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
                <FormField
                  control={form.control}
                  name="contactEmail"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input className="w-full" type="email" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="contactPhone"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Phone</FormLabel>
                      <FormControl>
                        <Input className="num w-full" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Address</FormLabel>
                    <FormControl>
                      <Input className="w-full" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Fieldset>

            <Fieldset
              title="Social links"
              description="Public icons in the footer. Leave blank to hide."
            >
              <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
                {SOCIAL_FIELDS.map(({ key, label, placeholder, Icon }) => (
                  <FormField
                    key={key}
                    control={form.control}
                    name={`social.${key}`}
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel className="flex items-center gap-2">
                          <Icon /> {label}
                        </FormLabel>
                        <FormControl>
                          <Input
                            className="w-full"
                            type="url"
                            inputMode="url"
                            placeholder={placeholder}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ))}
              </div>
            </Fieldset>
          </TabsContent>

          <TabsContent value="features" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Feature switches"
              description="Turn whole portal or public sections on or off without a deploy."
            >
              <div className="divide-y">
                {FEATURES.map((f) => (
                  <FormField
                    key={f.key}
                    control={form.control}
                    name={`features.${f.key}`}
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <FormLabel className="cursor-pointer">{f.label}</FormLabel>
                          <FormDescription className="text-xs">{f.hint}</FormDescription>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                ))}
              </div>
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Globe className="size-3.5 shrink-0" aria-hidden="true" />
                Feature changes take effect immediately after saving.
              </p>
            </Fieldset>
          </TabsContent>
        </form>
      </Form>
    </Tabs>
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
