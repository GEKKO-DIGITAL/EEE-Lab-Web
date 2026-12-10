"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { isAcademicProfile, type PersonPrivateContact, type PersonPublic } from "@eee/schemas";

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
import { CvUploadField, type CvUploadValue } from "@/features/people/components/cv-upload-field";
import {
  ProfilePublicationsEditor,
  serializePublicationDrafts,
  toPublicationDrafts,
  type PublicationDraft,
} from "@/features/people/components/profile-publications-editor";
import { StringListField } from "@/features/people/components/string-list-field";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const optionalUrl = z
  .string()
  .trim()
  .url("Enter a full URL, including https://")
  .max(500)
  .or(z.literal(""));

/** Client form schema: all fields present as strings so RHF types line up; converted before submit. */
const schema = z.object({
  headline: z.string().trim().max(600),
  bio: z.string().trim().max(50_000),
  message: z.string().trim().max(10_000),
  otherInfo: z.string().trim().max(50_000),
  interests: z.string().trim().max(5000),
  currentPosition: z.string().trim().max(160),
  currentOrganization: z.string().trim().max(160),
  website: optionalUrl,
  scholar: optionalUrl,
  linkedin: optionalUrl,
  facebook: optionalUrl,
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
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const isAlumni = person.type === "alumni";
  const isAcademic = isAcademicProfile(person);
  const isLeader = person.leadershipGroup !== null;
  const seeded = seedContacts(person, contact);
  const [contactEmails, setContactEmails] = useState<string[]>(seeded.emails);
  const [contactPhones, setContactPhones] = useState<string[]>(seeded.phones);
  const [academicInterests, setAcademicInterests] = useState<string[]>(person.interests ?? []);
  const [teachingExpertise, setTeachingExpertise] = useState<string[]>(
    person.teachingExpertise ?? [],
  );
  const [projectsAndAwards, setProjectsAndAwards] = useState<string[]>(
    person.projectsAndAwards ?? [],
  );
  const [books, setBooks] = useState<string[]>(person.books ?? []);
  const [publications, setPublications] = useState<PublicationDraft[]>(() =>
    toPublicationDrafts(person.researchPublications),
  );
  const [pubError, setPubError] = useState<string | null>(null);
  const [cv, setCv] = useState<CvUploadValue>({
    cvId: undefined,
    previewUrl: person.cvPath ?? null,
  });
  const [extraDirty, setExtraDirty] = useState(false);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      headline: person.headline ?? "",
      bio: person.bio ?? "",
      message: person.message ?? "",
      otherInfo: person.otherInfo ?? "",
      interests: (person.interests ?? []).join(", "),
      currentPosition: person.currentPosition ?? "",
      currentOrganization: person.currentOrganization ?? "",
      website: person.links?.website ?? "",
      scholar: person.links?.scholar ?? "",
      linkedin: person.links?.linkedin ?? "",
      facebook: person.links?.facebook ?? "",
      github: person.links?.github ?? "",
      researchgate: person.links?.researchgate ?? "",
      scopus: person.links?.scopus ?? "",
      webofscience: person.links?.webofscience ?? "",
      orcid: person.links?.orcid ?? "",
    },
  });

  function onSubmit(v: Values) {
    setPubError(null);
    let parsedPubs: ReturnType<typeof serializePublicationDrafts> | null = null;
    if (isAcademic) {
      parsedPubs = serializePublicationDrafts(publications);
      if (!parsedPubs.ok) {
        setPubError(parsedPubs.error);
        toast.error("Check research publications", { description: parsedPubs.error });
        return;
      }
    }
    const cleanItems = (list: string[], max = 50) =>
      list
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, max);

    start(async () => {
      const emails = cleanItems(contactEmails, 3);
      const phones = cleanItems(contactPhones, 3);
      const nextInterests = isAcademic
        ? cleanItems(academicInterests, 50)
        : v.interests
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 50);
      const nextTeaching = cleanItems(teachingExpertise, 50);
      const nextProjects = cleanItems(projectsAndAwards, 50);
      const nextBooks = cleanItems(books, 50);
      const nextPubs = parsedPubs?.ok ? parsedPubs.items : [];

      const res = await updateMyProfileAction({
        headline: v.headline,
        bio: v.bio,
        ...(isLeader ? { message: v.message } : {}),
        ...(isAcademic
          ? {
              teachingExpertise: nextTeaching,
              researchPublications: nextPubs,
              projectsAndAwards: nextProjects,
              books: nextBooks,
              otherInfo: v.otherInfo,
            }
          : {}),
        interests: nextInterests,
        currentPosition: v.currentPosition,
        currentOrganization: v.currentOrganization,
        links: {
          website: v.website || undefined,
          scholar: v.scholar || undefined,
          linkedin: v.linkedin || undefined,
          facebook: v.facebook || undefined,
          github: v.github || undefined,
          orcid: v.orcid || undefined,
          researchgate: v.researchgate || undefined,
          scopus: v.scopus || undefined,
          webofscience: v.webofscience || undefined,
        },
        contactEmails: emails,
        contactPhones: phones,
        cvMediaId: cv.cvId,
      });
      if (res.ok) {
        toast.success("Profile saved", { description: "Your public page has been updated." });
        form.reset(v);
        setContactEmails(emails);
        setContactPhones(phones);
        setCv((prev) => ({
          cvId: undefined,
          previewUrl: prev.previewUrl,
          fileName: prev.fileName,
        }));
        if (isAcademic) {
          setAcademicInterests(nextInterests);
          setTeachingExpertise(nextTeaching);
          setProjectsAndAwards(nextProjects);
          setBooks(nextBooks);
          setPublications(toPublicationDrafts(nextPubs));
        }
        setExtraDirty(false);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "people"] }),
          qc.invalidateQueries({ queryKey: keys.people.all }),
          qc.invalidateQueries({ queryKey: ["search"] }),
        ]);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  const isDirty = form.formState.isDirty || extraDirty;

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
                <FormLabel>{isAcademic ? "Description" : "Bio"}</FormLabel>
                <FormControl>
                  <Textarea className="w-full" rows={8} {...field} />
                </FormControl>
                <FormDescription className="text-xs">
                  Up to 50,000 characters. Separate paragraphs with a blank line.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          {!isAcademic ? (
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
                  <FormDescription className="text-xs">Comma-separated, up to 50.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}
        </Fieldset>

        {isLeader ? (
          <Fieldset
            title="Landing page message"
            description="Shown on the Leadership page and Executive cards on the home page — not on the profile page."
          >
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Message for the home page</FormLabel>
                  <FormControl>
                    <Textarea
                      className="w-full"
                      rows={6}
                      placeholder="Message to lab students, researchers, and visitors."
                      {...field}
                    />
                  </FormControl>
                  <FormDescription className="text-xs">Up to 10,000 characters.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </Fieldset>
        ) : null}

        {isAcademic ? (
          <>
            <Fieldset
              title="Academic & research details"
              description="Add items one by one — each displays as a clean list on your public profile."
            >
              <StringListField
                label="Teaching expertise"
                description="Courses taught, academic specializations, or supervision areas."
                values={teachingExpertise}
                onChange={(next) => {
                  setTeachingExpertise(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. Solid State Electronic Devices"
                addLabel="Add teaching expertise"
                disabled={pending}
              />
              <StringListField
                label="Research interests"
                description="Up to 50 research topics (up to 300 characters each)."
                values={academicInterests}
                onChange={(next) => {
                  setAcademicInterests(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. First-principles DFT modeling of lead-free perovskite solar cells"
                addLabel="Add research interest"
                max={50}
                maxLength={300}
                disabled={pending}
              />
              <StringListField
                label="Projects & awards"
                description="Funded research projects, grants, honours, and awards."
                values={projectsAndAwards}
                onChange={(next) => {
                  setProjectsAndAwards(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. University Research Grant — DFT Modeling of Double Perovskites (2025)"
                addLabel="Add project or award"
                disabled={pending}
              />
              <StringListField
                label="Books"
                description="Authored or edited books and book chapters."
                values={books}
                onChange={(next) => {
                  setBooks(next);
                  setExtraDirty(true);
                }}
                placeholder="e.g. Computational Materials Science: Principles & Applications (2024)"
                addLabel="Add book"
                disabled={pending}
              />
              <FormField
                control={form.control}
                name="otherInfo"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Others</FormLabel>
                    <FormControl>
                      <Textarea
                        className="w-full"
                        rows={4}
                        placeholder="Professional memberships, editorial boards, committees, certifications"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </Fieldset>

            <Fieldset
              title="Research publications"
              description="Keep your journal articles, conference papers, and book chapters in one dedicated section."
            >
              <ProfilePublicationsEditor
                items={publications}
                onChange={(next) => {
                  setPublications(next);
                  setPubError(null);
                  setExtraDirty(true);
                }}
                disabled={pending}
                error={pubError}
              />
            </Fieldset>
          </>
        ) : null}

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

        <Fieldset
          title="Curriculum Vitae (CV)"
          description="Optional PDF download button shown alongside your profile links."
        >
          <CvUploadField
            value={cv}
            onChange={(next) => {
              setCv(next);
              setExtraDirty(true);
            }}
            disabled={pending}
          />
        </Fieldset>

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
            onEmailsChange={(next) => {
              setContactEmails(next);
              setExtraDirty(true);
            }}
            onPhonesChange={(next) => {
              setContactPhones(next);
              setExtraDirty(true);
            }}
            disabled={pending}
          />
        </Fieldset>

        <div className="bg-background/90 sticky bottom-0 -mx-1 flex flex-col gap-2 border-t px-1 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {isDirty ? (
            <span className="text-muted-foreground text-xs sm:mr-auto">Unsaved changes</span>
          ) : null}
          <Button type="submit" disabled={pending || !isDirty} className="press w-full sm:w-auto">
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
