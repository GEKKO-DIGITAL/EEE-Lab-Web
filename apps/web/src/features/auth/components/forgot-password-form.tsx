"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MailCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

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

import { AuthError, AuthHeading } from "./auth-shared";

const schema = z.object({ email: z.string().trim().email("Enter a valid email address") });

export function ForgotPasswordForm({ firebaseReady }: { firebaseReady: boolean }) {
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit({ email }: { email: string }) {
    setState("busy");
    setError(null);
    try {
      const { getFirebaseAuth } = await import("@/lib/firebase/client");
      const { sendPasswordResetEmail } = await import("firebase/auth");
      await sendPasswordResetEmail(getFirebaseAuth(), email);
    } catch {
      // Intentionally identical outcome: don't reveal whether an account exists.
    }
    setState("sent");
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="bg-success/12 text-success flex size-12 items-center justify-center rounded-full">
          <MailCheck className="size-6" />
        </span>
        <AuthHeading
          title="Check your inbox"
          description="If an account exists for that email, we've sent a link to reset the password."
        />
        <Button variant="outline" asChild>
          <Link href="/sign-in">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        title="Reset your password"
        description="Enter the email you registered with and we'll send a reset link."
      />
      <AuthError message={error} />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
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
          <Button type="submit" className="w-full" disabled={!firebaseReady || state === "busy"}>
            {state === "busy" ? <Loader2 className="size-4 animate-spin" /> : null}
            Send reset link
          </Button>
        </form>
      </Form>
      <p className="text-muted-foreground text-center text-sm">
        <Link href="/sign-in" className="text-primary font-medium hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
