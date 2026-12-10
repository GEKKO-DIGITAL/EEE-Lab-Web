"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  ADVISORY_BOARD_ROLES,
  LAB_ROLE_LABEL,
  LAB_ROLE_TIERS,
  LEADERSHIP_GROUP_LABEL,
  PERSON_GENDER_LABEL,
  labRole,
  leadershipGroup,
  matchAdvisoryBoardRole,
  optionalStudentIdInput,
  personGender,
  personType,
  personVisibility,
  STUDENT_ID_PLACEHOLDER,
  teacherDesignations,
  type PaperPublic,
  type Person,
  type PersonType,
  type ResearchAreaPublic,
} from "@eee/schemas";

import { PROFILE_LINKS } from "@/components/shared/brand-icons";
import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { savePersonAction } from "@/features/people/admin-actions";
import { ContactListFields } from "@/features/people/components/contact-list-fields";
import { CvUploadField, type CvUploadValue } from "@/features/people/components/cv-upload-field";
import {
  ProfilePublicationsEditor,
  serializePublicationDrafts,
  toPublicationDrafts,
  type PublicationDraft,
} from "@/features/people/components/profile-publications-editor";
import { ProfileListTable } from "@/features/people/components/profile-list-table";
import { PERSON_TYPE_LABEL } from "@/features/people/labels";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\//i.test(v), "Must start with https://");

const LINK_KEYS = PROFILE_LINKS.map((l) => l.key);

const schema = z.object({
  type: personType,
  firstName: z.string().trim().min(1, "Required").max(80),
  lastName: z.string().trim().min(1, "Required").max(80),
  studentId: optionalStudentIdInput,
  batch: z.string().trim().max(20),
  session: z.string().trim().max(20),
  gender: z.enum(["", ...personGender.options]),
  graduationYear: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "Enter a 4-digit year"),
  designation: z.string().trim().max(80),
  currentPosition: z.string().trim().max(160),
  currentOrganization: z.string().trim().max(160),
  interests: z.string().trim().max(5000),
  headline: z.string().trim().max(600),
  bio: z.string().trim().max(50_000),
  message: z.string().trim().max(10_000),
  otherInfo: z.string().trim().max(50_000),
  publicEmail: z.string().trim().email("Enter a valid email").or(z.literal("")),
  visibility: personVisibility,
  featured: z.boolean(),
  mentor: z.boolean(),
  leadershipGroup: z.enum(["none", ...leadershipGroup.options]),
  labRole: z.enum(["none", ...labRole.options]),
  staffId: z.string().trim().max(20),
  links: z.object(Object.fromEntries(LINK_KEYS.map((k) => [k, optionalUrl]))),
});
type Values = z.infer<typeof schema>;

function tabForPersonField(field: string, academicProfile: boolean): string {
  if (field === "otherInfo" && academicProfile) return "academic";
  if (field === "links" || field.startsWith("links.")) return "links";
  if (field === "researchPublications") return "publications";
  return "profile";
}

function firstPersonFieldError(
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

export function PersonForm({
  person,
  areas,
  defaultType = "student",
  backHref,
  photoPreviewUrl = null,
  cvPreviewUrl = null,
  linkedPapers = [],
}: {
  person: Person | null;
  areas: ResearchAreaPublic[];
  defaultType?: PersonType;
  backHref: string;
  /** Resolved browser URL for the current photo (storage paths stay server-only). */
  photoPreviewUrl?: string | null;
  /** Resolved browser URL for the current CV PDF, if uploaded. */
  cvPreviewUrl?: string | null;
  /** Published lab papers linked to this person via authorIds. */
  linkedPapers?: PaperPublic[];
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [areaIds, setAreaIds] = useState<string[]>(person?.researchAreaIds ?? []);
  const [photo, setPhoto] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: photoPreviewUrl,
  });
  const [cv, setCv] = useState<CvUploadValue>({
    cvId: undefined,
    previewUrl: cvPreviewUrl,
  });
  const [contactEmails, setContactEmails] = useState<string[]>(person?.contactEmails ?? []);
  const [contactPhones, setContactPhones] = useState<string[]>(person?.contactPhones ?? []);
  const [academicInterests, setAcademicInterests] = useState<string[]>(person?.interests ?? []);
  const [teachingExpertise, setTeachingExpertise] = useState<string[]>(
    person?.teachingExpertise ?? [],
  );
  const [projectsAndAwards, setProjectsAndAwards] = useState<string[]>(
    person?.projectsAndAwards ?? [],
  );
  const [books, setBooks] = useState<string[]>(person?.books ?? []);
  const [publications, setPublications] = useState<PublicationDraft[]>(() =>
    toPublicationDrafts(person?.researchPublications),
  );
  const [pubError, setPubError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [extraDirty, setExtraDirty] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: person?.type ?? defaultType,
      firstName: person?.firstName ?? "",
      lastName: person?.lastName ?? "",
      studentId: person?.studentId ?? "",
      batch: person?.batch ?? "",
      session: person?.session ?? "",
      gender: person?.gender ?? "",
      graduationYear: person?.graduationYear ? String(person.graduationYear) : "",
      designation:
        person?.leadershipGroup === "advisory"
          ? (matchAdvisoryBoardRole(person.designation)?.designation ?? person?.designation ?? "")
          : (person?.designation ?? ""),
      currentPosition: person?.currentPosition ?? "",
      currentOrganization: person?.currentOrganization ?? "",
      // Older docs may omit array fields — never call `.join` on undefined during SSR.
      interests: (person?.interests ?? []).join(", "),
      headline: person?.headline ?? "",
      bio: person?.bio ?? "",
      message: person?.message ?? "",
      otherInfo: person?.otherInfo ?? "",
      publicEmail: person?.publicEmail ?? "",
      visibility: person?.visibility ?? "public",
      featured: Boolean(person?.featured),
      mentor: person?.type === "alumni" && Boolean(person?.mentor),
      leadershipGroup:
        person?.leadershipGroup &&
        (leadershipGroup.options as readonly string[]).includes(person.leadershipGroup)
          ? person.leadershipGroup
          : !person && defaultType === "staff"
            ? "advisory"
            : "none",
      labRole:
        person?.labRole && (labRole.options as readonly string[]).includes(person.labRole)
          ? person.labRole
          : "none",
      staffId: person?.staffId ?? "",
      links: Object.fromEntries(
        LINK_KEYS.map((k) => [k, person?.links?.[k] ?? ""]),
      ) as Values["links"],
    },
  });
  const type = form.watch("type");
  const leadership = form.watch("leadershipGroup");
  const isMentor = type === "alumni" && form.watch("mentor");
  const academic = type === "student" || type === "alumni";
  const faculty = type === "teacher" || type === "staff";
  const isAdvisory = leadership === "advisory";
  const academicProfile = type === "teacher" || leadership !== "none";

  useEffect(() => {
    if (!academicProfile && activeTab === "academic") {
      setActiveTab("profile");
    }
  }, [academicProfile, activeTab]);

  const formId = "admin-person-form";
  const isDirty = form.formState.isDirty || extraDirty;
  const pubCount = academicProfile
    ? publications.filter((p) => p.title.trim().length > 0).length
    : 0;
  const publicationsBadge = pubCount + linkedPapers.length || undefined;
  const tabTriggerClass =
    "data-[state=active]:text-primary after:bg-primary focus-visible:ring-0 flex-none rounded-none border-0 px-1.5 pb-3 pt-1 text-sm font-medium shadow-none after:bottom-0 after:h-[2px] focus-visible:border-transparent data-[state=active]:border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none";
  const tabOptions: Array<{ value: string; label: string; badge?: number }> = [
    { value: "profile", label: "Profile" },
    ...(academicProfile ? [{ value: "academic", label: "Academic" }] : []),
    { value: "publications", label: "Publications", badge: publicationsBadge },
    { value: "links", label: "Links & CV" },
  ];

  function revertChanges() {
    form.reset();
    setAreaIds(person?.researchAreaIds ?? []);
    setPhoto({ mediaId: undefined, previewUrl: photoPreviewUrl });
    setCv({ cvId: undefined, previewUrl: cvPreviewUrl });
    setContactEmails(person?.contactEmails ?? []);
    setContactPhones(person?.contactPhones ?? []);
    setAcademicInterests(person?.interests ?? []);
    setTeachingExpertise(person?.teachingExpertise ?? []);
    setProjectsAndAwards(person?.projectsAndAwards ?? []);
    setBooks(person?.books ?? []);
    setPublications(toPublicationDrafts(person?.researchPublications));
    setPubError(null);
    setExtraDirty(false);
    setConfirmOpen(false);
    toast.success("Changes reverted", { description: "Unsaved edits were discarded." });
  }

  function onInvalid(errors: FieldErrors<Values>) {
    const first = firstPersonFieldError(errors);
    if (first) {
      setActiveTab(tabForPersonField(first.field, academicProfile));
    }
    toast.error("Please fix the highlighted fields", {
      description: first?.message ?? "Check the form fields and try saving again.",
    });
  }

  function onSubmit(v: Values) {
    setPubError(null);
    const isAcademicSubmit = v.type === "teacher" || v.leadershipGroup !== "none";
    let parsedPubs: ReturnType<typeof serializePublicationDrafts> | null = null;
    if (isAcademicSubmit) {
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
      const advisorySubmit = v.leadershipGroup === "advisory";
      const res = await savePersonAction({
        id: person?.id,
        data: {
          ...v,
          gender: v.gender === "" ? null : v.gender,
          graduationYear: v.graduationYear ? Number(v.graduationYear) : null,
          mentor: v.type === "alumni" ? v.mentor : false,
          featured: v.type === "student" || v.type === "alumni" ? v.featured : false,
          leadershipGroup: v.leadershipGroup === "none" ? null : v.leadershipGroup,
          labRole: advisorySubmit || v.labRole === "none" ? null : v.labRole,
          staffId: advisorySubmit ? "" : v.staffId,
          researchAreaIds: advisorySubmit ? [] : areaIds,
          links: Object.fromEntries(
            Object.entries(v.links).filter(([, u]) => u),
          ) as Person["links"],
          interests: isAcademicSubmit
            ? cleanItems(academicInterests, 50)
            : v.interests
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 50),
          teachingExpertise: isAcademicSubmit ? cleanItems(teachingExpertise, 50) : undefined,
          researchPublications: isAcademicSubmit && parsedPubs?.ok ? parsedPubs.items : undefined,
          projectsAndAwards: isAcademicSubmit ? cleanItems(projectsAndAwards, 50) : undefined,
          books: isAcademicSubmit ? cleanItems(books, 50) : undefined,
          otherInfo: isAcademicSubmit ? v.otherInfo : undefined,
          contactEmails: cleanItems(contactEmails, 3),
          contactPhones: cleanItems(contactPhones, 3),
          photoMediaId: photo.mediaId,
          cvMediaId: cv.cvId,
        },
      });
      if (res.ok) {
        toast.success(person ? "Profile updated" : "Profile created");
        setPhoto({ mediaId: undefined, previewUrl: photo.previewUrl });
        setCv((prev) => ({
          cvId: undefined,
          previewUrl: prev.previewUrl,
          fileName: prev.fileName,
        }));
        form.reset(v);
        setExtraDirty(false);
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "people"] }),
          qc.invalidateQueries({ queryKey: keys.people.all }),
          qc.invalidateQueries({ queryKey: ["search"] }),
        ]);
        router.push(person ? backHref : `/portal/admin/people/${res.data.id}`);
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        const firstServerField = res.error.fieldErrors
          ? Object.keys(res.error.fieldErrors)[0]
          : undefined;
        if (firstServerField) {
          setActiveTab(tabForPersonField(firstServerField, academicProfile));
        }
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  const researchAreasField = !isAdvisory ? (
    <div className="flex min-w-0 flex-col gap-2">
      <FormLabel>Research areas</FormLabel>
      {areas.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {areas.map((a) => {
            const checked = areaIds.includes(a.id);
            return (
              <li key={a.id} className="min-w-0">
                <label className="has-[[data-state=checked]]:border-primary/50 has-[[data-state=checked]]:bg-primary/5 flex min-h-10 cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={checked}
                    disabled={pending || (!checked && areaIds.length >= 6)}
                    onCheckedChange={(v) => {
                      setAreaIds((prev) => (v ? [...prev, a.id] : prev.filter((x) => x !== a.id)));
                      setExtraDirty(true);
                    }}
                  />
                  <span className="min-w-0 break-words">{a.name}</span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground rounded-md border border-dashed px-3 py-2.5 text-xs">
          No active research areas yet.{" "}
          <Link
            href="/portal/admin/research-areas"
            className="text-primary font-medium hover:underline"
          >
            Create research areas
          </Link>{" "}
          to assign them here.
        </p>
      )}
    </div>
  ) : null;

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col gap-6">
      <div className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-14 z-20 -mx-4 border-b px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 2xl:-mx-14 2xl:px-14">
        <div className="py-3 md:hidden">
          <Label htmlFor="person-section-select" className="sr-only">
            Profile section
          </Label>
          <Select value={activeTab} onValueChange={setActiveTab}>
            <SelectTrigger id="person-section-select" className="w-full">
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
            {academicProfile ? (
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
          </TabsList>
        </div>
        <div className="flex flex-col gap-2 pb-3 pt-1 sm:flex-row sm:items-center sm:justify-end sm:gap-3 md:pt-3">
          {isDirty ? (
            <span className="text-muted-foreground text-xs sm:mr-auto">Unsaved changes</span>
          ) : (
            <span className="text-muted-foreground text-xs sm:mr-auto">
              {person
                ? "Photo, CV, lists and text all save together. Use Save when you are done."
                : "Fill in the details, then create the profile."}
            </span>
          )}
          {person && isDirty ? (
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
            disabled={pending || (Boolean(person) && !isDirty)}
            className="press w-full sm:w-auto"
            onClick={() => setConfirmOpen(true)}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            {person ? "Save changes" : "Create profile"}
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{person ? "Save changes?" : "Save this profile?"}</DialogTitle>
            <DialogDescription>
              {person
                ? "Are you sure you want to save the changes to this public profile?"
                : "Are you sure you want to create this profile?"}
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
            <Fieldset title="Profile photo">
              <ImageUploadField
                kind="person-photo"
                value={photo}
                onChange={(next) => {
                  setPhoto(next);
                  setExtraDirty(true);
                }}
                label="Photo"
                emptyTitle="Upload a profile photo"
                description="JPG, PNG or WebP under 1 MB preferred. Larger photos are compressed automatically to 1 MB. Square crops work best. Replacing a photo removes the previous file."
                alt={person ? `${person.fullName} profile photo` : "Profile photo"}
                aspectClassName="aspect-square max-w-[12rem]"
                disabled={pending}
              />
            </Fieldset>

            <Fieldset title="Identity">
              <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                <FormField
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Type</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(next) => {
                          field.onChange(next);
                          if (next === "staff" && form.getValues("leadershipGroup") === "none") {
                            form.setValue("leadershipGroup", "advisory", { shouldDirty: true });
                          } else if (next !== "staff" && next !== "teacher") {
                            form.setValue("leadershipGroup", "none", { shouldDirty: true });
                          }
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {personType.options.map((t) => (
                            <SelectItem key={t} value={t}>
                              {PERSON_TYPE_LABEL[t]}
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
                  name="firstName"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>First name</FormLabel>
                      <FormControl>
                        <Input className="w-full" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem className="min-w-0 sm:col-span-2 lg:col-span-1">
                      <FormLabel>Last name</FormLabel>
                      <FormControl>
                        <Input className="w-full" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="gender"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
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
              </div>
              {academic ? (
                <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                  <FormField
                    control={form.control}
                    name="studentId"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Student ID</FormLabel>
                        <FormControl>
                          <Input
                            className="num w-full"
                            placeholder={STUDENT_ID_PLACEHOLDER}
                            maxLength={40}
                            autoCapitalize="characters"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="batch"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Batch</FormLabel>
                        <FormControl>
                          <Input className="num w-full" placeholder="2019" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="session"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Session</FormLabel>
                        <FormControl>
                          <Input className="num w-full" placeholder="2019-20" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="graduationYear"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Graduation year</FormLabel>
                        <FormControl>
                          <Input
                            className="num w-full"
                            inputMode="numeric"
                            placeholder={type === "alumni" ? "2023" : "Expected"}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ) : null}
              {!isAdvisory ? (
                <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
                  <FormField
                    control={form.control}
                    name="labRole"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>MRSL position</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none">No position</SelectItem>
                            {LAB_ROLE_TIERS.map((tier) => (
                              <SelectGroup key={tier.key}>
                                <SelectLabel>{tier.title}</SelectLabel>
                                {tier.roles.map((r) => (
                                  <SelectItem key={r} value={r}>
                                    {LAB_ROLE_LABEL[r]}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription className="text-xs">
                          Coordination or research personnel role, listed on /leadership.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {faculty ? (
                    <FormField
                      control={form.control}
                      name="staffId"
                      render={({ field }) => (
                        <FormItem className="min-w-0">
                          <FormLabel>ID</FormLabel>
                          <FormControl>
                            <Input className="num w-full" placeholder="2487" {...field} />
                          </FormControl>
                          <FormDescription className="text-xs">
                            University employee ID, shown on /leadership.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ) : null}
                </div>
              ) : null}
              {faculty ? (
                <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="leadershipGroup"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Leadership page</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none">Not listed</SelectItem>
                            {leadershipGroup.options.map((g) => (
                              <SelectItem key={g} value={g}>
                                {LEADERSHIP_GROUP_LABEL[g]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription className="text-xs">Shown on /leadership.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="designation"
                    render={({ field }) => {
                      const matchedAdvisory = isAdvisory
                        ? matchAdvisoryBoardRole(field.value)
                        : null;
                      const advisorySelectValue = matchedAdvisory
                        ? matchedAdvisory.designation
                        : field.value
                          ? "__custom__"
                          : "";
                      return (
                        <FormItem className="min-w-0">
                          <FormLabel>
                            {isAdvisory ? "Advisory Board position" : "Designation"}
                          </FormLabel>
                          {isAdvisory ? (
                            <div className="flex min-w-0 flex-col gap-2">
                              <Select
                                value={advisorySelectValue}
                                onValueChange={(next) => {
                                  if (next === "__custom__") return;
                                  field.onChange(next);
                                }}
                              >
                                <FormControl>
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Select Advisory Board seat" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {ADVISORY_BOARD_ROLES.map((r) => (
                                    <SelectItem key={r.designation} value={r.designation}>
                                      {r.designation} — {r.seat}
                                    </SelectItem>
                                  ))}
                                  {field.value && !matchedAdvisory ? (
                                    <SelectItem value="__custom__">Other: {field.value}</SelectItem>
                                  ) : null}
                                </SelectContent>
                              </Select>
                              {field.value && !matchedAdvisory ? (
                                <Input
                                  className="w-full"
                                  placeholder="Custom advisory title"
                                  value={field.value}
                                  onChange={field.onChange}
                                />
                              ) : null}
                            </div>
                          ) : type === "teacher" ? (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <FormControl>
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="Select" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {teacherDesignations.map((d) => (
                                  <SelectItem key={d} value={d}>
                                    {d}
                                  </SelectItem>
                                ))}
                                {field.value &&
                                !(teacherDesignations as readonly string[]).includes(
                                  field.value,
                                ) ? (
                                  <SelectItem value={field.value}>{field.value}</SelectItem>
                                ) : null}
                              </SelectContent>
                            </Select>
                          ) : (
                            <FormControl>
                              <Input className="w-full" placeholder="Lab Technician" {...field} />
                            </FormControl>
                          )}
                          <FormDescription className="text-xs">
                            {isAdvisory
                              ? "Official seat on the MRSL Advisory Board (sets Chairman/Member and order)."
                              : type === "teacher"
                                ? "Academic title shown on public pages."
                                : "Role or title shown on public pages."}
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />
                  <FormField
                    control={form.control}
                    name="publicEmail"
                    render={({ field }) => (
                      <FormItem className="min-w-0 sm:col-span-2 lg:col-span-1">
                        <FormLabel>Institutional email</FormLabel>
                        <FormControl>
                          <Input className="w-full" type="email" {...field} />
                        </FormControl>
                        <FormDescription className="text-xs">
                          Shown on the public profile.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ) : null}

              {type === "alumni" ? (
                <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
                  <FormField
                    control={form.control}
                    name="currentPosition"
                    render={({ field }) => (
                      <FormItem className="min-w-0">
                        <FormLabel>Current position</FormLabel>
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
              ) : null}
            </Fieldset>

            <Fieldset title="About">
              <FormField
                control={form.control}
                name="headline"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Headline</FormLabel>
                    <FormControl>
                      <Input
                        className="w-full"
                        placeholder="Power electronics · renewable integration"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="bio"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>{academicProfile ? "Biography / Description" : "Bio"}</FormLabel>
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
              {leadership !== "none" ? (
                <FormField
                  control={form.control}
                  name="message"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Message for the Leadership &amp; home pages</FormLabel>
                      <FormControl>
                        <Textarea
                          className="w-full"
                          rows={6}
                          placeholder="Message from this leader to students, researchers, and visitors."
                          {...field}
                        />
                      </FormControl>
                      <FormDescription className="text-xs">
                        Shown on the Leadership page and Executive cards on the home page (up to
                        10,000 characters).
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}
              {!academicProfile ? (
                <FormField
                  control={form.control}
                  name="interests"
                  render={({ field }) => (
                    <FormItem className="min-w-0">
                      <FormLabel>Interests</FormLabel>
                      <FormControl>
                        <Input
                          className="w-full"
                          placeholder="microgrids, embedded systems"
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
              {!academicProfile ? researchAreasField : null}
            </Fieldset>

            <Fieldset
              title="Public contact"
              description="Shown on the public profile. Institutional email stays above for faculty."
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

            <Fieldset title="Visibility">
              <div className="flex flex-col gap-4">
                <FormField
                  control={form.control}
                  name="visibility"
                  render={({ field }) => (
                    <FormItem className="min-w-0 sm:max-w-xs">
                      <FormLabel>Who can see this profile</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="public">Everyone</SelectItem>
                          <SelectItem value="members">Signed-in members only</SelectItem>
                          <SelectItem value="hidden">Hidden</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {type === "alumni" ? (
                  <FormField
                    control={form.control}
                    name="mentor"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start gap-2.5 space-y-0 rounded-lg border p-3.5 sm:max-w-md">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => field.onChange(checked === true)}
                            className="mt-0.5"
                          />
                        </FormControl>
                        <div className="flex flex-col gap-0.5 leading-snug">
                          <FormLabel className="cursor-pointer font-medium">
                            Assign as Mentor
                          </FormLabel>
                          <FormDescription className="text-xs">
                            Feature this alumnus in the Mentor section on the homepage and People
                            directory instead of the Alumni section.
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />
                ) : null}
                {academic ? (
                  <FormField
                    control={form.control}
                    name="featured"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-start gap-2.5 space-y-0 rounded-lg border p-3.5 sm:max-w-md">
                        <FormControl>
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => field.onChange(checked === true)}
                            className="mt-0.5"
                          />
                        </FormControl>
                        <div className="flex flex-col gap-0.5 leading-snug">
                          <FormLabel className="cursor-pointer font-medium">
                            Highlight on homepage
                          </FormLabel>
                          <FormDescription className="text-xs">
                            Spotlight this{" "}
                            {isMentor ? "mentor" : type === "alumni" ? "alumnus" : "student"} in the
                            People section on the home page (max {type === "alumni" ? 5 : 4};
                            highlighting a new one automatically rotates out the oldest).
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />
                ) : null}
              </div>
            </Fieldset>
          </TabsContent>
          {academicProfile ? (
            <TabsContent value="academic" className="mt-0 flex flex-col gap-6">
              <Fieldset
                title="Academic & research details"
                description="Add items one by one — displayed as lists on Advisory Board, Joint Director, and faculty profiles."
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
                  placeholder="e.g. University Research Grant (2025)"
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
                  placeholder="e.g. Computational Materials Science (2024)"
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
                {researchAreasField}
              </Fieldset>
            </TabsContent>
          ) : null}
          <TabsContent value="publications" className="mt-0 flex flex-col gap-6">
            <Fieldset
              title="Research publications"
              description={
                academicProfile
                  ? "Structured journal articles, conference papers, and book chapters displayed alongside linked lab papers."
                  : "Approved lab papers where this person is a linked author appear here."
              }
            >
              <ProfilePublicationsEditor
                items={publications}
                linkedPapers={linkedPapers}
                showManualEditor={academicProfile}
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
              description="Optional PDF shown as a CV download button next to the profile links."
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

            <Fieldset title="Links">
              <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-5">
                {PROFILE_LINKS.map(({ key, label, Icon, placeholder }) => (
                  <FormField
                    key={key}
                    control={form.control}
                    name={`links.${key}` as `links.${string}` as never}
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
