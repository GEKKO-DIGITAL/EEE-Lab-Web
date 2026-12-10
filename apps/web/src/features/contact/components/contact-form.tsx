"use client";

import { useEffect, useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { contactInput, type ContactInput } from "@eee/schemas";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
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
import { sendContactMessageAction } from "@/features/contact/actions";
import { applyFieldErrors } from "@/lib/forms";

// Same shape as `contactInput` but with `topic` required, so RHF's input/output types line up.
const formSchema = contactInput.extend({
  topic: z.enum(["general", "admission", "research", "alumni", "press", "other"]),
});

const TOPICS: { value: ContactInput["topic"]; label: string }[] = [
  { value: "general", label: "General enquiry" },
  { value: "admission", label: "Admissions" },
  { value: "research", label: "Research collaboration" },
  { value: "alumni", label: "Alumni relations" },
  { value: "press", label: "Press and media" },
  { value: "other", label: "Something else" },
];

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<ContactInput>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", email: "", subject: "", body: "", topic: "general", website: "" },
  });

  // "?topic=research" (e.g. from the home page's collaboration section) preselects the topic.
  // Read on the client so the page itself stays static.
  useEffect(() => {
    const topic = new URLSearchParams(window.location.search).get("topic");
    const match = TOPICS.find((t) => t.value === topic);
    if (match) form.setValue("topic", match.value);
  }, [form]);

  function onSubmit(values: ContactInput) {
    start(async () => {
      const { getAppCheckToken } = await import("@/lib/firebase/app-check.client");
      const res = await sendContactMessageAction(values, await getAppCheckToken());
      if (res.ok) {
        setSent(true);
        form.reset();
      } else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }

  if (sent) {
    return (
      <div className="bg-card flex flex-col items-start gap-3 rounded-xl border p-6" role="status">
        <CheckCircle2 className="text-success size-6" />
        <h3 className="text-lg font-semibold">Message sent</h3>
        <p className="text-muted-foreground text-sm">
          Thanks for reaching out. The department office reads every message and replies by email,
          usually within two working days.
        </p>
        <Button variant="outline" size="sm" onClick={() => setSent(false)}>
          Send another
        </Button>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="bg-card flex flex-col gap-5 rounded-xl border p-6"
        noValidate
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Your name</FormLabel>
                <FormControl>
                  <Input autoComplete="name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
          <FormField
            control={form.control}
            name="topic"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Topic</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {TOPICS.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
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
            name="subject"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Subject</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="body"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Message</FormLabel>
              <FormControl>
                <Textarea rows={6} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {/* Honeypot — hidden from humans, tempting for bots. */}
        <div className="absolute -left-[9999px] size-px overflow-hidden" aria-hidden>
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" {...form.register("website")} />
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">We only use your email to reply.</p>
          <Button type="submit" disabled={pending} className="press">
            <Send className="size-4" /> {pending ? "Sending…" : "Send message"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
