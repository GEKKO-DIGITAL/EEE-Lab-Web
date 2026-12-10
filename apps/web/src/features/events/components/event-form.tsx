"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import {
  EVENT_FORMAT_LABEL,
  EVENT_MAX_GALLERY_IMAGES,
  EVENT_TYPE_LABEL,
  eventFormat,
  eventType,
  resolveEventFormat,
  type Event,
} from "@eee/schemas";

import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
import {
  MultiImageUploadField,
  type MultiMediaItem,
} from "@/components/shared/multi-image-upload-field";
import { PersonPicker, type PickedPerson } from "@/components/shared/person-picker";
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
import { saveEventAction } from "@/features/events/actions";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const AUDIENCE: { value: Event["audience"]; label: string; hint: string }[] = [
  { value: "public", label: "Public", hint: "Listed on the website" },
  { value: "members", label: "Members", hint: "Signed-in students, alumni and staff" },
  { value: "students", label: "Students", hint: "Current students only" },
  { value: "alumni", label: "Alumni", hint: "Alumni only" },
];

const schema = z.object({
  title: z.string().trim().min(3, "Add a title").max(200),
  type: eventType,
  summary: z.string().trim().max(600),
  description: z.string().trim().max(20_000),
  startAt: z.string().min(1, "When does it start?"),
  endAt: z.string(),
  location: z.string().trim().max(200),
  format: eventFormat,
  audience: z.enum(["public", "members", "students", "alumni"]),
  registrationOpen: z.boolean(),
  registrationDeadline: z.string(),
  capacity: z.string().trim().regex(/^\d*$/, "Whole number"),
  featured: z.boolean(),
});
type Values = z.infer<typeof schema>;

/** ISO → `datetime-local` value in the browser's zone. */
function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

export function EventForm({
  event,
  initialCoverUrl,
  initialGallery = [],
  initialOrganizers,
  canPublish,
  canFeature = false,
  backHref,
}: {
  event: Event | null;
  initialCoverUrl?: string | null;
  initialGallery?: Array<{ id: string; previewUrl: string }>;
  initialOrganizers: PickedPerson[];
  canPublish: boolean;
  canFeature?: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [organizers, setOrganizers] = useState<PickedPerson[]>(initialOrganizers);
  const [cover, setCover] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: initialCoverUrl ?? null,
  });
  const [gallery, setGallery] = useState<MultiMediaItem[]>(() =>
    initialGallery.map((g) => ({ kind: "existing", id: g.id, previewUrl: g.previewUrl })),
  );
  const [coverError, setCoverError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: event?.title ?? "",
      type: event?.type ?? "seminar",
      summary: event?.summary ?? "",
      description: event?.description ?? "",
      startAt: toLocalInput(event?.startAt),
      endAt: toLocalInput(event?.endAt),
      location: event?.location ?? "",
      format: event ? resolveEventFormat(event) : "onsite",
      audience: event?.audience ?? "public",
      registrationOpen: event?.registrationOpen ?? false,
      registrationDeadline: toLocalInput(event?.registrationDeadline),
      capacity: event?.capacity != null ? String(event.capacity) : "",
      featured: event?.featured ?? false,
    },
  });
  const registrationOpen = form.watch("registrationOpen");
  const format = form.watch("format");

  const [pendingStatus, setPendingStatus] = useState<"draft" | "published" | null>(null);

  function submit(status: "draft" | "published") {
    return form.handleSubmit((v) => {
      if (pending) return;
      setCoverError(null);
      setPendingStatus(status);
      start(async () => {
        try {
          const res = await saveEventAction({
            id: event?.id ?? null,
            status,
            data: {
              title: v.title,
              type: v.type,
              summary: v.summary,
              description: v.description,
              startAt: toIso(v.startAt),
              endAt: toIso(v.endAt),
              location: v.location,
              format: v.format,
              isOnline: v.format !== "onsite",
              audience: v.audience,
              registrationOpen: v.registrationOpen,
              registrationDeadline: v.registrationOpen ? toIso(v.registrationDeadline) : null,
              capacity: v.registrationOpen && v.capacity ? Number(v.capacity) : null,
              organizerIds: organizers.map((o) => o.id),
              featured: canFeature ? v.featured : (event?.featured ?? false),
              coverMediaId: cover.mediaId,
              galleryItems: gallery.map((item) =>
                item.kind === "existing"
                  ? { kind: "existing" as const, id: item.id }
                  : { kind: "new" as const, mediaId: item.mediaId },
              ),
            },
          });
          if (res.ok) {
            toast.success(status === "published" ? "Event published" : "Saved as draft");
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["admin", "table", "events"] }),
              qc.invalidateQueries({ queryKey: keys.events.all }),
              qc.invalidateQueries({ queryKey: ["search"] }),
            ]);
            router.push(backHref);
            router.refresh();
          } else {
            applyFieldErrors(form, res.error.fieldErrors);
            if (res.error.fieldErrors?.cover) setCoverError(res.error.fieldErrors.cover);
            toast.error(res.error.title, { description: res.error.description });
          }
        } catch {
          toast.error("Could not save event", { description: "Please try again." });
        } finally {
          setPendingStatus(null);
        }
      });
    })();
  }

  return (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-8" noValidate>
        <Section title="Event">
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
          <div className="grid gap-5 sm:grid-cols-2">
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
                      {eventType.options.map((t) => (
                        <SelectItem key={t} value={t}>
                          {EVENT_TYPE_LABEL[t]}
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
              name="audience"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Audience</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {AUDIENCE.map((a) => (
                        <SelectItem key={a.value} value={a.value}>
                          {a.label} <span className="text-muted-foreground">· {a.hint}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="summary"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Summary</FormLabel>
                <FormControl>
                  <Input placeholder="One or two sentences shown in lists" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Details</FormLabel>
                <FormControl>
                  <Textarea rows={7} {...field} />
                </FormControl>
                <FormDescription>
                  Agenda, speakers, prerequisites. Separate paragraphs with a blank line.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <ImageUploadField
            kind="event-cover"
            value={cover}
            onChange={(next) => {
              setCoverError(null);
              setCover(next);
            }}
            error={coverError}
            disabled={pending}
            alt="Event cover preview"
          />
          <MultiImageUploadField
            kind="event-photo"
            items={gallery}
            onChange={setGallery}
            max={EVENT_MAX_GALLERY_IMAGES}
            label={`Additional event photos (up to ${EVENT_MAX_GALLERY_IMAGES})`}
            description={`Share up to ${EVENT_MAX_GALLERY_IMAGES} extra images along with the cover. JPG, PNG or WebP (2 MB max each).`}
            disabled={pending}
          />
        </Section>

        <Section title="When & where">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="startAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Starts</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" className="num" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="endAt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Ends</FormLabel>
                  <FormControl>
                    <Input type="datetime-local" className="num" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="format"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Format</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {eventFormat.options.map((fmt) => (
                        <SelectItem key={fmt} value={fmt}>
                          {EVENT_FORMAT_LABEL[fmt]}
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
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {format === "online"
                      ? "Meeting platform / link"
                      : format === "hybrid"
                        ? "Venue & online platform"
                        : "Venue"}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        format === "online"
                          ? "Zoom / Google Meet"
                          : format === "hybrid"
                            ? "Seminar Room 301 + Zoom"
                            : "Seminar Room 301, EEE Building"
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </Section>

        <Section title="Organizers">
          <PersonPicker
            type="teacher"
            value={organizers}
            onChange={setOrganizers}
            multiple
            max={10}
            placeholder="Add faculty organizers"
            disabled={pending}
          />
          <p className="text-muted-foreground text-xs">
            Organizers can edit this event and see the registration list.
          </p>
        </Section>

        <Section title="Registration">
          <FormField
            control={form.control}
            name="registrationOpen"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2 space-y-0">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <FormLabel className="font-normal">Members can register in the portal</FormLabel>
              </FormItem>
            )}
          />
          {registrationOpen ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="registrationDeadline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Registration deadline</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" className="num" {...field} />
                    </FormControl>
                    <FormDescription>Leave blank to close when the event starts.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="capacity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Capacity</FormLabel>
                    <FormControl>
                      <Input
                        inputMode="numeric"
                        placeholder="Unlimited"
                        className="num"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>Extra sign-ups go on a waitlist.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          ) : null}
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
              {event?.status === "published" ? "Save & keep published" : "Publish"}
            </Button>
          ) : null}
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
