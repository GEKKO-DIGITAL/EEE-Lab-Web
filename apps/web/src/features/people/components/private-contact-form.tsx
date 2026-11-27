"use client";

import { useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import type { PersonPrivateContact } from "@eee/schemas";

import { FormSection } from "@/components/shared/form-section";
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
import { savePrivateContactAction } from "@/features/people/admin-actions";
import { applyFieldErrors } from "@/lib/forms";

const schema = z.object({
  phone: z.string().trim().max(32),
  personalEmail: z.string().trim().email("Enter a valid email").or(z.literal("")),
  address: z.string().trim().max(300),
  emergencyContact: z.string().trim().max(160),
});
type Values = z.infer<typeof schema>;

export function PrivateContactForm({
  personId,
  contact,
}: {
  personId: string;
  contact: PersonPrivateContact | null;
}) {
  const [pending, start] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      phone: contact?.phone ?? "",
      personalEmail: contact?.personalEmail ?? "",
      address: contact?.address ?? "",
      emergencyContact: contact?.emergencyContact ?? "",
    },
  });
  function onSubmit(v: Values) {
    start(async () => {
      const res = await savePrivateContactAction({
        id: personId,
        data: {
          phone: v.phone || null,
          personalEmail: v.personalEmail || null,
          address: v.address || null,
          emergencyContact: v.emergencyContact || null,
        },
      });
      if (res.ok) toast.success("Private contact saved");
      else {
        applyFieldErrors(form, res.error.fieldErrors);
        toast.error(res.error.title, { description: res.error.description });
      }
    });
  }
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FormSection
          title="Private contact"
          description="Visible to staff only. Never shown on the public site."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input className="num" {...field} />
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
                    <Input type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="emergencyContact"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Emergency contact</FormLabel>
                  <FormControl>
                    <Input placeholder="Name · relation · phone" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}{" "}
              Save private contact
            </Button>
          </div>
        </FormSection>
      </form>
    </Form>
  );
}
