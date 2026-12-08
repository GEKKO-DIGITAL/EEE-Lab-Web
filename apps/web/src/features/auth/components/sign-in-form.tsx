"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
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
import { PasswordInput } from "@/components/ui/password-input";

import { AuthError, AuthHeading, GoogleButton, OrDivider } from "./auth-shared";
import { AuthStatusOverlay } from "./auth-status-overlay";
import { useFirebaseAuth } from "./use-firebase-auth";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

export function SignInForm({ firebaseReady, reason }: { firebaseReady: boolean; reason?: string }) {
  const auth = useFirebaseAuth("sign-in");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const loading = auth.busy !== null || auth.redirecting;

  return (
    <div className="flex flex-col gap-6">
      <AuthStatusOverlay
        open={loading}
        title="Signing you in…"
        description="Verifying your credentials and opening your portal."
      />
      <AuthHeading title="Welcome back" description="Sign in to your department account." />
      {reason === "session" ? (
        <AuthError message="Your session ended. Please sign in again." />
      ) : null}
      <AuthError message={auth.error} />
      <GoogleButton
        onClick={() => void auth.withGoogle()}
        busy={auth.busy === "google"}
        disabled={!firebaseReady || loading}
      />
      <OrDivider />
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((v) => auth.withEmail(v.email, v.password))}
          className="flex flex-col gap-4"
          noValidate
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel>Password</FormLabel>
                  <Link
                    href="/forgot-password"
                    className="text-muted-foreground hover:text-foreground text-xs"
                  >
                    Forgot password?
                  </Link>
                </div>
                <FormControl>
                  <PasswordInput autoComplete="current-password" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={!firebaseReady || loading}>
            {auth.busy === "email" ? <Loader2 className="size-4 animate-spin" /> : null}
            Sign in
          </Button>
        </form>
      </Form>
      {!firebaseReady ? (
        <p className="text-muted-foreground text-center text-xs">
          Email and Google sign-in are unavailable in this environment.
        </p>
      ) : null}
      <p className="text-muted-foreground text-center text-sm">
        New here?{" "}
        <Link href="/sign-up" className="text-primary font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
