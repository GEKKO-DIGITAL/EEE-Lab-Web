"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  PERSON_GENDER_LABEL,
  personGender,
  isAcademicProfile,
  type PaperPublic,
  type PersonPrivateContact,
  type PersonPublic,
} from "@eee/schemas";

import { PROFILE_LINKS } from "@/components/shared/brand-icons";
import {
  ResearchAreaPicker,
  type ResearchAreaOption,
} from "@/components/shared/research-area-picker";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ChangePasswordSection } from "@/features/auth/components/change-password-section";
import { updateMyProfileAction } from "@/features/people/actions";
import { ContactListFields } from "@/features/people/components/contact-list-fields";
import { ProfileCvEditor } from "@/features/people/components/profile-cv-editor";
import { ProfileListTable } from "@/features/people/components/profile-list-table";
import {
  ProfilePublicationsEditor,
  serializePublicationDrafts,
  toPublicationDrafts,
  type PublicationDraft,
} from "@/features/people/components/profile-publications-editor";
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
  gender: z.enum(["", ...personGender.options]),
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

const LINK_FIELD_KEYS = new Set<string>(PROFILE_LINKS.map((l) => l.key));

function tabForProfileField(field: string, isAcademic: boolean): string {
  if (field === "otherInfo" && isAcademic) return "academic";
  if (LINK_FIELD_KEYS.has(field) || field.startsWith("links.")) return "links";
  if (field === "researchPublications") return "publications";
  return "profile";
}

function firstFieldError(errors: FieldErrors<Values>): { field: string; message?: string } | null {
  for (const [key, err] of Object.entries(errors)) {
    if (!err) continue;
    if (typeof err.message === "string" && err.message) {
      return { field: key, message: err.message };
    }
    return { field: key };
  }
  return null;
}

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
  requests,
  pendingRequestCount = 0,
  requestsTabLabel = "Requests",
  linkedPapers = [],
  hasPasswordProvider = true,
  areas = [],
}: {
  person: PersonPublic;
  /** Active research areas the member can pick for their profile and publications. */
  areas?: ResearchAreaOption[];
  contact: PersonPrivateContact | null;
  /** Rendered in the Requests / Pending Approvals tab, outside the profile <form>. */
  requests?: ReactNode;
  pendingRequestCount?: number;
  requestsTabLabel?: string;
  /** Published lab papers linked to this person via authorIds. */
  linkedPapers?: PaperPublic[];
  hasPasswordProvider?: boolean;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const isAlumni = person.type === "alumni";
  const isAcademic = isAcademicProfile(person);
  const isLeader = person.leadershipGroup !== null;
  const canPickAreas = person.leadershipGroup !== "advisory";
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
  const [areaIds, setAreaIds] = useState<string[]>(person.researchAreaIds ?? []);
  const [publications, setPublications] = useState<PublicationDraft[]>(() =>
    toPublicationDrafts(person.researchPublications),
  );
  const [pubError, setPubError] = useState<string | null>(null);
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
      gender: person.gender ?? "",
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

  function onInvalid(errors: FieldErrors<Values>) {
    const first = firstFieldError(errors);
    if (first) {
      setActiveTab(tabForProfileField(first.field, isAcademic));
    }
    toast.error("Please fix the highlighted fields", {
      description: first?.message ?? "Check the form fields and try saving again.",
    });
  }

  function onSubmit(v: Values) {
    if (pending) return;
    setPubError(null);
    let parsedPubs: ReturnType<typeof serializePublicationDrafts> | null = null;
    if (isAcademic) {
      parsedPubs = serializePublicationDrafts(publications);
      if (!parsedPubs.ok) {
        setPubError(parsedPubs.error);
        setActiveTab("publications");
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

      try {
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
          ...(canPickAreas ? { researchAreaIds: areaIds } : {}),
          currentPosition: v.currentPosition,
          currentOrganization: v.currentOrganization,
          gender: v.gender === "" ? null : v.gender,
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
        });
        if (res.ok) {
          toast.success("Profile saved", { description: "Your public page has been updated." });
          form.reset(v);
          setContactEmails(emails);
          setContactPhones(phones);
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
          const firstServerField = res.error.fieldErrors
            ? Object.keys(res.error.fieldErrors)[0]
            : undefined;
          if (firstServerField) {
            setActiveTab(tabForProfileField(firstServerField, isAcademic));
          }
          toast.error(res.error.title, { description: res.error.description });
        }
      } catch {
        toast.error("Could not save profile", { description: "Please try again." });
      }
    });
  }

  const isDirty = form.formState.isDirty || extraDirty;
  const pubCount = publications.filter((p) => p.title.trim().length > 0).length;
  const tabTriggerClass =
    "data-[state=active]:text-primary after:bg-primary focus-visible:ring-0 flex-none rounded-none border-0 px-1.5 pb-3 pt-1 text-sm font-medium shadow-none after:bottom-0 after:h-[2px] focus-visible:border-transparent data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none";

  const formId = "my-profile-form";

  const publicationsBadge = pubCount + linkedPapers.length || undefined;
  const tabOptions: Array<{ value: string; label: string; badge?: number }> = [
    { value: "profile", label: "Profile" },
    ...(isAcademic ? [{ value: "academic", label: "Academic" }] : []),
    { value: "publications", label: "Publications", badge: publicationsBadge },
    { value: "links", label: "Links & CV" },
    {
      value: "requests",
      label: requestsTabLabel,
      badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
    },
  ];

  function revertChanges() {
    form.reset();
    setContactEmails([...seeded.emails]);
    setContactPhones([...seeded.phones]);
    setAcademicInterests([...(person.interests ?? [])]);
    setTeachingExpertise([...(person.teachingExpertise ?? [])]);
    setProjectsAndAwards([...(person.projectsAndAwards ?? [])]);
    setBooks([...(person.books ?? [])]);
    setAreaIds([...(person.researchAreaIds ?? [])]);
    setPublications(toPublicationDrafts(person.researchPublications));
    setPubError(null);
    setExtraDirty(false);
    setConfirmOpen(false);
    toast.success("Changes reverted", {
      description: "Your unsaved edits were discarded.",
    });
  }

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-6">
      <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-14 z-20 -mx-4 border-b px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 2xl:-mx-14 2xl:px-14">
        <div className="py-3 md:hidden">
          <Label htmlFor="profile-section-select" className="sr-only">
            Profile section
          </Label>
          <Select value={activeTab} onValueChange={setActiveTab}>
            <SelectTrigger id="profile-section-select" className="w-full">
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
            <TabsTrigger value="profile" className={tabTriggerClass}>
              Profile
            </TabsTrigger>
            {isAcademic ? (
              <TabsTrigger value="academic" className={tabTriggerClass}>
                Academic
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="publications" className={tabTriggerClass}>
              <span>Publications</span>
              {publicationsBadge ? (
                <span className="num bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none">
                  {publicationsBadge}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="links" className={tabTriggerClass}>
              Links &amp; CV
            </TabsTrigger>
            <TabsTrigger value="requests" className={tabTriggerClass}>
              <span>{requestsTabLabel}</span>
              {pendingRequestCount > 0 ? (
                <span className="num bg-copper/15 text-copper rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none">
                  {pendingRequestCount}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </div>
        <div className="flex flex-col gap-2 pb-3 pt-1 sm:flex-row sm:items-center sm:justify-end sm:gap-3 md:pt-3">
          {isDirty ? (
            <span className="text-muted-foreground text-xs sm:mr-auto">Unsaved changes</span>
          ) : (
            <span className="text-muted-foreground text-xs sm:mr-auto">
              Photo and CV save on their own. Use Save for text and lists.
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
            Save changes
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save changes?</DialogTitle>
            <DialogDescription>
              Are you sure you want to save the changes to your public profile?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              className="w-full sm:w-auto"
              disabled={pending}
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
              Yes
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
          <TabsContent value="profile" className="mt-0 flex flex-col gap-6">
            <Fieldset title="About you" description="Shown on your public profile.">
              <FormField
                control={form.control}
                name="gender"
                render={({ field }) => (
                  <FormItem className="min-w-0 max-w-xs">
                    <FormLabel>Gender</FormLabel>
                    <Select
                      value={field.value || "none"}
                      onValueChange={(value) => field.onChange(value === "none" ? "" : value)}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select gender" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">Not set</SelectItem>
                        {personGender.options.map((g) => (
                          <SelectItem key={g} value={g}>
                            {PERSON_GENDER_LABEL[g]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription className="text-xs">
                      Used for Male / Female filtering on people lists.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
                      <FormDescription className="text-xs">
                        Comma-separated, up to 50.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
            </Fieldset>

            {canPickAreas ? (
              <Fieldset
                title="Research areas"
                description="The lab areas you work in. You're counted on these areas' cards and listed on their pages."
              >
                <ResearchAreaPicker
                  areas={areas}
                  value={areaIds}
                  disabled={pending}
                  onChange={(next) => {
                    setAreaIds(next);
                    setExtraDirty(true);
                  }}
                  empty="The lab hasn't published any research areas yet."
                />
              </Fieldset>
            ) : null}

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
                      <FormDescription className="text-xs">
                        Up to 10,000 characters.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </Fieldset>
            ) : null}

            {isAlumni ? (
              <Fieldset
                title="Where you are now"
                description="Helps students and classmates find you."
              >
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
          </TabsContent>

          {isAcademic ? (
            <TabsContent value="academic" className="mt-0 flex flex-col gap-6">
              <Fieldset
                title="Academic & research details"
                description="Add items one by one — each displays as a clean list on your public profile."
              >
                <ProfileListTable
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
                <ProfileListTable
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
                <ProfileListTable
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
                <ProfileListTable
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
            </TabsContent>
          ) : null}

          <TabsContent value="publications" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Research publications"
              description={
                isAcademic
                  ? "Lab papers linked to you appear first. You can also add CV entries below."
                  : "Approved lab papers where you are a linked author appear here."
              }
            >
              <ProfilePublicationsEditor
                areas={areas}
                items={publications}
                linkedPapers={linkedPapers}
                showManualEditor={isAcademic}
                onChange={(next) => {
                  setPublications(next);
                  setPubError(null);
                  setExtraDirty(true);
                }}
                disabled={pending}
                error={pubError}
              />
            </Fieldset>
          </TabsContent>

          <TabsContent value="links" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Curriculum Vitae (CV)"
              description="Optional PDF download button shown alongside your profile links. Uploads save immediately."
            >
              <ProfileCvEditor person={person} />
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
          </TabsContent>
        </form>
      </Form>

      {activeTab === "profile" ? (
        <ChangePasswordSection hasPasswordProvider={hasPasswordProvider} />
      ) : null}

      <TabsContent value="requests" className="mt-0 flex flex-col gap-6">
        {requests ?? (
          <p className="text-muted-foreground text-sm">No requests available for this account.</p>
        )}
      </TabsContent>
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
