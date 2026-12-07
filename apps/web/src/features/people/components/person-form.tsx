"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  LAB_ROLE_LABEL,
  LAB_ROLE_TIERS,
  LEADERSHIP_GROUP_LABEL,
  labRole,
  leadershipGroup,
  personType,
  personVisibility,
  teacherDesignations,
  type Person,
  type PersonType,
  type ResearchAreaPublic,
} from "@eee/schemas";

import { PROFILE_LINKS } from "@/components/shared/brand-icons";
import { FormSection } from "@/components/shared/form-section";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { savePersonAction } from "@/features/people/admin-actions";
import { applyFieldErrors } from "@/lib/forms";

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
  studentId: z.string().trim().max(40),
  batch: z.string().trim().max(20),
  session: z.string().trim().max(20),
  graduationYear: z
    .string()
    .trim()
    .regex(/^(\d{4})?$/, "Enter a 4-digit year"),
  designation: z.string().trim().max(80),
  currentPosition: z.string().trim().max(160),
  currentOrganization: z.string().trim().max(160),
  interests: z.string().trim().max(1200),
  headline: z.string().trim().max(600),
  bio: z.string().trim().max(20_000),
  message: z.string().trim().max(1500),
  publicEmail: z.string().trim().email("Enter a valid email").or(z.literal("")),
  visibility: personVisibility,
  rank: z.coerce.number().int().min(0).max(999),
  leadershipGroup: z.enum(["none", ...leadershipGroup.options]),
  labRole: z.enum(["none", ...labRole.options]),
  staffId: z.string().trim().max(20),
  links: z.object(Object.fromEntries(LINK_KEYS.map((k) => [k, optionalUrl]))),
});
type Values = z.infer<typeof schema>;

const TYPE_LABEL: Record<PersonType, string> = {
  student: "Student",
  alumni: "Alumni",
  teacher: "Teacher",
  staff: "Staff",
};

export function PersonForm({
  person,
  areas,
  defaultType = "student",
  backHref,
}: {
  person: Person | null;
  areas: ResearchAreaPublic[];
  defaultType?: PersonType;
  backHref: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [areaIds, setAreaIds] = useState<string[]>(person?.researchAreaIds ?? []);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: person?.type ?? defaultType,
      firstName: person?.firstName ?? "",
      lastName: person?.lastName ?? "",
      studentId: person?.studentId ?? "",
      batch: person?.batch ?? "",
      session: person?.session ?? "",
      graduationYear: person?.graduationYear ? String(person.graduationYear) : "",
      designation: person?.designation ?? "",
      currentPosition: person?.currentPosition ?? "",
      currentOrganization: person?.currentOrganization ?? "",
      interests: person?.interests.join(", ") ?? "",
      headline: person?.headline ?? "",
      bio: person?.bio ?? "",
      message: person?.message ?? "",
      publicEmail: person?.publicEmail ?? "",
      visibility: person?.visibility ?? "public",
      rank: person?.rank ?? 100,
      leadershipGroup: person?.leadershipGroup ?? "none",
      labRole: person?.labRole ?? "none",
      staffId: person?.staffId ?? "",
      links: Object.fromEntries(
        LINK_KEYS.map((k) => [k, person?.links?.[k] ?? ""]),
      ) as Values["links"],
    },
  });
  const type = form.watch("type");
  const leadership = form.watch("leadershipGroup");
  const academic = type === "student" || type === "alumni";
  const faculty = type === "teacher" || type === "staff";

  function onSubmit(v: Values) {
    start(async () => {
      const res = await savePersonAction({
        id: person?.id,
        data: {
          ...v,
          graduationYear: v.graduationYear ? Number(v.graduationYear) : null,
          leadershipGroup: v.leadershipGroup === "none" ? null : v.leadershipGroup,
          labRole: v.labRole === "none" ? null : v.labRole,
          researchAreaIds: areaIds,
          links: Object.fromEntries(
            Object.entries(v.links).filter(([, u]) => u),
          ) as Person["links"],
          interests: v.interests
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 20),
        },
      });
      if (res.ok) {
        toast.success(person ? "Profile updated" : "Profile created");
        router.push(person ? backHref : `/portal/admin/people/${res.data.id}`);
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
        <FormSection title="Identity">
          <div className="grid gap-5 sm:grid-cols-3">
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
                      {personType.options.map((t) => (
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
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>First name</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Last name</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          {academic ? (
            <div className="grid gap-5 sm:grid-cols-4">
              <FormField
                control={form.control}
                name="studentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Student ID</FormLabel>
                    <FormControl>
                      <Input className="num" placeholder="2019-1-80-001" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="batch"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Batch</FormLabel>
                    <FormControl>
                      <Input className="num" placeholder="2019" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="session"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Session</FormLabel>
                    <FormControl>
                      <Input className="num" placeholder="2019-20" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="graduationYear"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Graduation year</FormLabel>
                    <FormControl>
                      <Input
                        className="num"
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
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="labRole"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>MRSL position</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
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
                  <FormDescription>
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
                  <FormItem>
                    <FormLabel>Staff ID</FormLabel>
                    <FormControl>
                      <Input className="num" placeholder="2487" {...field} />
                    </FormControl>
                    <FormDescription>University employee ID, shown on /leadership.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}
          </div>
          {faculty ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <FormField
                control={form.control}
                name="leadershipGroup"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Leadership page</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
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
                    <FormDescription>Shown on /leadership.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="designation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Designation</FormLabel>
                    {type === "teacher" ? (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {teacherDesignations.map((d) => (
                            <SelectItem key={d} value={d}>
                              {d}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <FormControl>
                        <Input placeholder="Lab Technician" {...field} />
                      </FormControl>
                    )}
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="publicEmail"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Institutional email</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} />
                    </FormControl>
                    <FormDescription>Shown on the public profile.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="rank"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Display order</FormLabel>
                    <FormControl>
                      <Input type="number" className="num" min={0} max={999} {...field} />
                    </FormControl>
                    <FormDescription>Lower numbers appear first.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          ) : null}
          {type === "alumni" ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="currentPosition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Current position</FormLabel>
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
          ) : null}
        </FormSection>

        <FormSection title="Profile">
          <FormField
            control={form.control}
            name="headline"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Headline</FormLabel>
                <FormControl>
                  <Input placeholder="Power electronics · renewable integration" {...field} />
                </FormControl>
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
          {leadership !== "none" ? (
            <FormField
              control={form.control}
              name="message"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Message for the home page</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="A short message from this leader to visitors (a few sentences)."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}
          <FormField
            control={form.control}
            name="interests"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Interests</FormLabel>
                <FormControl>
                  <Input placeholder="microgrids, embedded systems" {...field} />
                </FormControl>
                <FormDescription>Comma-separated, up to 20.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex flex-col gap-2">
            <FormLabel>Research areas</FormLabel>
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
          </div>
        </FormSection>

        <FormSection title="Links">
          <div className="grid gap-5 sm:grid-cols-2">
            {PROFILE_LINKS.map(({ key, label, Icon, placeholder }) => (
              <FormField
                key={key}
                control={form.control}
                name={`links.${key}` as `links.${string}` as never}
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
        </FormSection>

        <FormSection title="Visibility">
          <FormField
            control={form.control}
            name="visibility"
            render={({ field }) => (
              <FormItem className="max-w-xs">
                <FormLabel>Who can see this profile</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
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
        </FormSection>

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.push(backHref)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={pending} className="press">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{" "}
            {person ? "Save changes" : "Create profile"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
