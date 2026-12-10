"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { OPPORTUNITY_KIND_LABEL, opportunityKind } from "@eee/schemas";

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
import { postOpportunityAction } from "@/features/opportunities/actions";
import { applyFieldErrors } from "@/lib/forms";
import { keys } from "@/lib/query/keys";

const schema = z
  .object({
    title: z.string().trim().min(3, "Add a title").max(160),
    organization: z.string().trim().min(2, "Who is hiring or funding?").max(160),
    kind: opportunityKind,
    location: z.string().trim().max(120),
    isRemote: z.boolean(),
    summary: z.string().trim().max(600),
    description: z
      .string()
      .trim()
      .min(20, "Describe the role, requirements and how to apply")
      .max(20_000),
    applyUrl: z.string().trim().url("Enter a full URL").max(500).or(z.literal("")),
    applyEmail: z.string().trim().email("Enter a valid email").or(z.literal("")),
    deadline: z.string(),
  })
  .refine((v) => v.isRemote || v.location.length > 0, {
    message: "Add a location or mark it remote",
    path: ["location"],
  });
type Values = z.infer<typeof schema>;

export function OpportunityForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const [pending, start] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      organization: "",
      kind: "job",
      location: "",
      isRemote: false,
      summary: "",
      description: "",
      applyUrl: "",
      applyEmail: "",
      deadline: "",
    },
  });

  function onSubmit(v: Values) {
    start(async () => {
      const res = await postOpportunityAction({
        ...v,
        deadline: v.deadline ? new Date(`${v.deadline}T23:59:59`).toISOString() : null,
      });
      if (res.ok) {
        toast.success("Submitted for moderation", {
          description: "The office reviews postings before members see them.",
        });
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["admin", "table", "opportunities"] }),
          qc.invalidateQueries({ queryKey: keys.opportunities.all }),
        ]);
        router.push("/portal/opportunities");
        router.refresh();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="bg-card flex flex-col gap-6 rounded-xl border p-5"
        noValidate
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>Title</FormLabel>
                <FormControl>
                  <Input placeholder="Graduate Electrical Engineer" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="organization"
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
                    {opportunityKind.options.map((k) => (
                      <SelectItem key={k} value={k}>
                        {OPPORTUNITY_KIND_LABEL[k]}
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
                <FormLabel>Location</FormLabel>
                <FormControl>
                  <Input placeholder="Dhaka" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="isRemote"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2 space-y-0 pt-7">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />
                </FormControl>
                <FormLabel className="font-normal">Remote-friendly</FormLabel>
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="summary"
          render={({ field }) => (
            <FormItem>
              <FormLabel>One-line summary</FormLabel>
              <FormControl>
                <Input {...field} />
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
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea rows={8} {...field} />
              </FormControl>
              <FormDescription>
                Responsibilities, requirements, compensation if you can share it.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid gap-5 sm:grid-cols-3">
          <FormField
            control={form.control}
            name="applyUrl"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Application link</FormLabel>
                <FormControl>
                  <Input type="url" placeholder="https://" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="applyEmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Application email</FormLabel>
                <FormControl>
                  <Input type="email" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="deadline"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Deadline</FormLabel>
                <FormControl>
                  <Input type="date" className="num" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Leave both link and email blank to collect applications inside the portal; you'll see
          applicants on the posting.
        </p>
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending} className="press">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{" "}
            Submit for moderation
          </Button>
        </div>
      </form>
    </Form>
  );
}
