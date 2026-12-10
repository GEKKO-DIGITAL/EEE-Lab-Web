"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { newsAudience, newsKind, type News } from "@eee/schemas";

import { FormSection } from "@/components/shared/form-section";
import { ImageUploadField, type CoverMediaValue } from "@/components/shared/image-upload-field";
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
import { saveNewsAction } from "@/features/news/actions";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const schema = z.object({
  title: z.string().trim().min(3, "Add a title").max(200),
  excerpt: z.string().trim().max(600),
  body: z.string().trim().min(1, "Write the article").max(20_000),
  kind: newsKind,
  audience: newsAudience,
  pinned: z.boolean(),
});
type Values = z.infer<typeof schema>;

const KIND_LABEL: Record<Values["kind"], string> = {
  news: "News",
  notice: "Notice",
  announcement: "Announcement",
  achievement: "Achievement",
};
const AUDIENCE_LABEL: Record<Values["audience"], string> = {
  public: "Everyone",
  members: "Signed-in members",
  students: "Students only",
  alumni: "Alumni only",
};

export function NewsForm({
  news,
  initialCoverUrl,
  canPublish,
  backHref,
}: {
  news: News | null;
  initialCoverUrl?: string | null;
  canPublish: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const [cover, setCover] = useState<CoverMediaValue>({
    mediaId: undefined,
    previewUrl: initialCoverUrl ?? null,
  });
  const [coverError, setCoverError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: news?.title ?? "",
      excerpt: news?.excerpt ?? "",
      body: news?.body ?? "",
      kind: news?.kind ?? "news",
      audience: news?.audience ?? "public",
      pinned: news?.pinned ?? false,
    },
  });

  const [pendingStatus, setPendingStatus] = useState<"draft" | "published" | null>(null);

  function submit(status: "draft" | "published") {
    return form.handleSubmit((v) => {
      if (pending) return;
      setCoverError(null);
      setPendingStatus(status);
      start(async () => {
        try {
          const res = await saveNewsAction({
            id: news?.id ?? null,
            status,
            data: {
              ...v,
              pinned: canPublish ? v.pinned : (news?.pinned ?? false),
              coverMediaId: cover.mediaId,
            },
          });
          if (res.ok) {
            toast.success(status === "published" ? "Published" : "Draft saved");
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["admin", "table", "news"] }),
              qc.invalidateQueries({ queryKey: keys.news.all }),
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
          toast.error("Could not save article", { description: "Please try again." });
        } finally {
          setPendingStatus(null);
        }
      });
    })();
  }

  return (
    <Form {...form}>
      <form onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-6" noValidate>
        <FormSection title="Article">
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
          <FormField
            control={form.control}
            name="excerpt"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Excerpt</FormLabel>
                <FormControl>
                  <Textarea rows={2} {...field} />
                </FormControl>
                <FormDescription>Shown in lists and link previews.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="body"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Body</FormLabel>
                <FormControl>
                  <Textarea rows={14} {...field} />
                </FormControl>
                <FormDescription>
                  Supports headings (#), bullet lists, numbered lists, **bold** and *italic*.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <ImageUploadField
            kind="news-cover"
            value={cover}
            onChange={(next) => {
              setCoverError(null);
              setCover(next);
            }}
            error={coverError}
            disabled={pending}
            alt="Article cover preview"
          />
        </FormSection>
        <FormSection title="Publishing">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="kind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kind</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {newsKind.options.map((k) => (
                        <SelectItem key={k} value={k}>
                          {KIND_LABEL[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                      {newsAudience.options.map((a) => (
                        <SelectItem key={a} value={a}>
                          {AUDIENCE_LABEL[a]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormItem>
              )}
            />
          </div>
          {canPublish ? (
            <FormField
              control={form.control}
              name="pinned"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(v) => field.onChange(v === true)}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">Pin to the top of News</FormLabel>
                </FormItem>
              )}
            />
          ) : null}
        </FormSection>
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
              {news?.status === "published" ? "Save & keep published" : "Publish"}
            </Button>
          ) : null}
        </div>
      </form>
    </Form>
  );
}
