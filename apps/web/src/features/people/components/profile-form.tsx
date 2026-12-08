"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { optionalPhoneSchema, type PersonPrivateContact, type PersonPublic } from "@eee/schemas";

import { PROFILE_LINKS } from "@/components/shared/brand-icons";
import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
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
import { Textarea } from "@/components/ui/textarea";
import { updateMyProfileAction } from "@/features/people/actions";
import { applyFieldErrors } from "@/lib/forms";

const optionalUrl = z
  .string()
  .trim()
  .url("Enter a full URL, including https://")
  .max(500)
  .or(z.literal(""));

/** Client form schema: all fields present as strings so RHF types line up; converted before submit. */
const schema = z.object({
  headline: z.string().trim().max(600),
  bio: z.string().trim().max(20_000),
  interests: z.string().trim().max(1500),
  currentPosition: z.string().trim().max(160),
  currentOrganization: z.string().trim().max(160),
  website: optionalUrl,
  scholar: optionalUrl,
  linkedin: optionalUrl,
  github: optionalUrl,
  orcid: optionalUrl,
  researchgate: optionalUrl,
  scopus: optionalUrl,
  webofscience: optionalUrl,
  phone: optionalPhoneSchema,
  personalEmail: z.string().trim().email("Enter a valid email").max(254).or(z.literal("")),
});
type Values = z.infer<typeof schema>;

export function ProfileForm({
  person,
  contact,
}: {
  person: PersonPublic;
  contact: PersonPrivateContact | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [photo, setPhoto] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: person.photoPath ?? null,
  });
  const isAlumni = person.type === "alumni";
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      headline: person.headline ?? "",
      bio: person.bio ?? "",
      interests: person.interests.join(", "),
      currentPosition: person.currentPosition ?? "",
      currentOrganization: person.currentOrganization ?? "",
      website: person.links.website ?? "",
      scholar: person.links.scholar ?? "",
      linkedin: person.links.linkedin ?? "",
      github: person.links.github ?? "",
      researchgate: person.links.researchgate ?? "",
      scopus: person.links.scopus ?? "",
      webofscience: person.links.webofscience ?? "",
      orcid: person.links.orcid ?? "",
      phone: contact?.phone ?? "",
      personalEmail: contact?.personalEmail ?? "",
    },
  });

  function onSubmit(v: Values) {
    start(async () => {
      const res = await updateMyProfileAction({
        headline: v.headline,
        bio: v.bio,
        interests: v.interests
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 20),
        currentPosition: v.currentPosition,
        currentOrganization: v.currentOrganization,
        links: {
          website: v.website || undefined,
          scholar: v.scholar || undefined,
          linkedin: v.linkedin || undefined,
          github: v.github || undefined,
          orcid: v.orcid || undefined,
          researchgate: v.researchgate || undefined,
          scopus: v.scopus || undefined,
          webofscience: v.webofscience || undefined,
        },
        phone: v.phone,
        personalEmail: v.personalEmail,
        photoMediaId: photo.mediaId,
      });
      if (res.ok) {
        toast.success("Profile saved", { description: "Your public page has been updated." });
        setPhoto((prev) => ({ mediaId: undefined, previewUrl: prev.previewUrl }));
        form.reset(v);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-8" noValidate>
        <Fieldset
          title="Profile photo"
          description="Shown on your public profile and directory card. Google sign-in accounts use their Gmail picture by default until you upload a photo."
        >
          <ImageUploadField
            kind="person-photo"
            label="Photo"
            description="JPG, PNG or WebP (optimised automatically, max 2 MB)."
            alt={person.fullName}
            value={photo}
            onChange={setPhoto}
            disabled={pending}
          />
        </Fieldset>
        <Fieldset title="About you" description="Shown on your public profile.">
          <FormField
            control={form.control}
            name="headline"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Headline</FormLabel>
                <FormControl>
                  <Input
                    placeholder={
                      isAlumni
                        ? "Power systems engineer at …"
                        : "Final-year student interested in embedded ML"
                    }
                    {...field}
                  />
                </FormControl>
                <FormDescription>One line under your name.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="bio"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Bio</FormLabel>
                <FormControl>
                  <Textarea rows={6} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="interests"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Interests</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Renewable energy, FPGA design, signal processing"
                    {...field}
                  />
                </FormControl>
                <FormDescription>Comma-separated, up to 20.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Fieldset>

        {isAlumni ? (
          <Fieldset title="Where you are now" description="Helps students and classmates find you.">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="currentPosition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Position</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currentOrganization"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Organisation</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Fieldset>
        ) : null}

        <Fieldset title="Links" description="Public. Leave blank to hide.">
          <div className="grid gap-5 sm:grid-cols-2">
            {PROFILE_LINKS.map(({ key: name, label, Icon, placeholder }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-2">
                      <Icon /> {label}
                    </FormLabel>
                    <FormControl>
                      <Input type="url" inputMode="url" placeholder={placeholder} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
        </Fieldset>

        <Fieldset
          title="Private contact"
          description="Only the department office can see these. Never shown publicly."
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input type="tel" autoComplete="tel" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="personalEmail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Personal email</FormLabel>
                  <FormControl>
                    <Input type="email" autoComplete="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </Fieldset>

        <div className="bg-background/90 sticky bottom-0 -mx-1 flex items-center justify-end gap-3 border-t px-1 py-3 backdrop-blur">
          {form.formState.isDirty ? (
            <span className="text-muted-foreground text-xs">Unsaved changes</span>
          ) : null}
          <Button type="submit" disabled={pending || !form.formState.isDirty} className="press">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            Save changes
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
    <fieldset className="bg-card grid gap-5 rounded-xl border p-5 lg:grid-cols-[220px_1fr]">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </fieldset>
  );
}
