"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { type PersonPrivateContact, type PersonPublic } from "@eee/schemas";

import { PROFILE_LINKS } from "@/components/shared/brand-icons";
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
import { ContactListFields } from "@/features/people/components/contact-list-fields";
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
});
type Values = z.infer<typeof schema>;

function seedContacts(person: PersonPublic, contact: PersonPrivateContact | null) {
  const emails =
    person.contactEmails?.length > 0
      ? [...person.contactEmails]
      : contact?.personalEmail
        ? [contact.personalEmail]
        : [];
  const phones =
    person.contactPhones?.length > 0
      ? [...person.contactPhones]
      : contact?.phone
        ? [contact.phone]
        : [];
  return { emails, phones };
}

export function ProfileForm({
  person,
  contact,
}: {
  person: PersonPublic;
  contact: PersonPrivateContact | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const isAlumni = person.type === "alumni";
  const seeded = seedContacts(person, contact);
  const [contactEmails, setContactEmails] = useState<string[]>(seeded.emails);
  const [contactPhones, setContactPhones] = useState<string[]>(seeded.phones);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      headline: person.headline ?? "",
      bio: person.bio ?? "",
      interests: (person.interests ?? []).join(", "),
      currentPosition: person.currentPosition ?? "",
      currentOrganization: person.currentOrganization ?? "",
      website: person.links?.website ?? "",
      scholar: person.links?.scholar ?? "",
      linkedin: person.links?.linkedin ?? "",
      github: person.links?.github ?? "",
      researchgate: person.links?.researchgate ?? "",
      scopus: person.links?.scopus ?? "",
      webofscience: person.links?.webofscience ?? "",
      orcid: person.links?.orcid ?? "",
    },
  });

  function onSubmit(v: Values) {
    start(async () => {
      const emails = contactEmails
        .map((e) => e.trim())
        .filter(Boolean)
        .slice(0, 3);
      const phones = contactPhones
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 3);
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
        contactEmails: emails,
        contactPhones: phones,
      });
      if (res.ok) {
        toast.success("Profile saved", { description: "Your public page has been updated." });
        form.reset(v);
        setContactEmails(emails);
        setContactPhones(phones);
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
        <Fieldset title="About you" description="Shown on your public profile.">
          <FormField
            control={form.control}
            name="headline"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Headline</FormLabel>
                <FormControl>
                  <Input
                    className="w-full"
                    placeholder={
                      isAlumni
                        ? "Power systems engineer at …"
                        : "Final-year student interested in embedded ML"
                    }
                    {...field}
                  />
                </FormControl>
                <FormDescription className="text-xs">One line under your name.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="bio"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Bio</FormLabel>
                <FormControl>
                  <Textarea className="w-full" rows={6} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="interests"
            render={({ field }) => (
              <FormItem className="min-w-0">
                <FormLabel>Interests</FormLabel>
                <FormControl>
                  <Input
                    className="w-full"
                    placeholder="Renewable energy, FPGA design, signal processing"
                    {...field}
                  />
                </FormControl>
                <FormDescription className="text-xs">Comma-separated, up to 20.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </Fieldset>

        {isAlumni ? (
          <Fieldset title="Where you are now" description="Helps students and classmates find you.">
            <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
              <FormField
                control={form.control}
                name="currentPosition"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Position</FormLabel>
                    <FormControl>
                      <Input className="w-full" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currentOrganization"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Organisation</FormLabel>
                    <FormControl>
                      <Input className="w-full" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </Fieldset>
        ) : null}

        <Fieldset title="Links" description="Public. Leave blank to hide.">
          <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
            {PROFILE_LINKS.map(({ key: name, label, Icon, placeholder }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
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

        <Fieldset
          title="Public contact"
          description="Shown on your public profile, beside any institutional email the lab has listed."
        >
          <ContactListFields
            emails={contactEmails}
            phones={contactPhones}
            onEmailsChange={setContactEmails}
            onPhonesChange={setContactPhones}
            disabled={pending}
          />
        </Fieldset>

        <div className="bg-background/90 sticky bottom-0 -mx-1 flex flex-col gap-2 border-t px-1 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {form.formState.isDirty ? (
            <span className="text-muted-foreground text-xs sm:mr-auto">Unsaved changes</span>
          ) : null}
          <Button
            type="submit"
            disabled={pending || !form.formState.isDirty}
            className="press w-full sm:w-auto"
          >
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
