"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { signUpFields, STUDENT_ID_PLACEHOLDER } from "@eee/schemas";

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
import { Textarea } from "@/components/ui/textarea";
import { strongPasswordSchema } from "@/lib/auth/password-policy";
import { cn } from "@/lib/utils";

import { AuthError, AuthHeading, GoogleButton, OrDivider } from "./auth-shared";
import { AuthStatusOverlay } from "./auth-status-overlay";
import { PasswordStrengthMeter } from "./password-strength-meter";
import { useFirebaseAuth } from "./use-firebase-auth";

const schema = signUpFields
  .extend({
    email: z.string().trim().email("Enter a valid email address"),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });
type Values = z.infer<typeof schema>;

export function SignUpForm({ firebaseReady }: { firebaseReady: boolean }) {
  const auth = useFirebaseAuth("sign-up");
  const [method, setMethod] = useState<"email" | "google">("email");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
      requestedRole: "student",
      requestedStudentId: "",
      requestedBatch: "",
      note: "",
    },
  });
  const role = form.watch("requestedRole");
  const watchedPassword = form.watch("password");

  async function submitGoogle() {
    // Validate the profile fields directly against signUpFields so hidden email/password
    // fields never interfere with Google sign-up validation.
    const v = form.getValues();
    const payload = {
      displayName: v.displayName,
      requestedRole: v.requestedRole,
      requestedStudentId: v.requestedStudentId,
      requestedBatch: v.requestedBatch,
      note: v.note || undefined,
    };
    const parsed = signUpFields.safeParse(payload);
    form.clearErrors();
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === "displayName" ||
          field === "requestedRole" ||
          field === "requestedStudentId" ||
          field === "requestedBatch" ||
          field === "note"
        ) {
          form.setError(field, { type: "manual", message: issue.message });
        }
      }
      return;
    }
    await auth.withGoogle(parsed.data);
  }

  const loading = auth.busy !== null || auth.redirecting;

  return (
    <div className="flex flex-col gap-6">
      <AuthStatusOverlay
        open={loading}
        title="Creating your account…"
        description="Setting up your department request."
      />
      <AuthHeading
        title="Create your account"
        description="For accepted MRSL students and alumni. Faculty and staff receive an invitation link instead."
      />
      <div className="bg-surface/70 border-border/80 text-muted-foreground rounded-xl border px-4 py-3 text-xs leading-relaxed">
        <span className="text-foreground font-medium">Looking to join a thesis team first?</span>{" "}
        Portal sign-up is for members already accepted into MRSL. Prospective IIUC EEE students can
        review{" "}
        <Link
          href="/people/students#join-mrsl"
          className="text-primary font-medium hover:underline"
        >
          prerequisites &amp; onboarding steps
        </Link>
        , explore our{" "}
        <Link href="/resources" className="text-primary font-medium hover:underline">
          simulation tools
        </Link>
        , or{" "}
        <Link href="/contact?topic=admission" className="text-primary font-medium hover:underline">
          reach out via Admissions
        </Link>
        .
      </div>
      <AuthError message={auth.error} />
      <Form {...form}>
        <form
          onSubmit={(e) => {
            if (method === "google") {
              e.preventDefault();
              void submitGoogle();
              return;
            }
            void form.handleSubmit((v) => {
              return auth.withEmail(v.email, v.password, {
                displayName: v.displayName,
                requestedRole: v.requestedRole,
                requestedStudentId: v.requestedStudentId,
                requestedBatch: v.requestedBatch,
                note: v.note || undefined,
              });
            })(e);
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <FormField
            control={form.control}
            name="requestedRole"
            render={({ field }) => (
              <FormItem>
                <FormLabel>I am a</FormLabel>
                <FormControl>
                  <div role="radiogroup" className="grid grid-cols-2 gap-2">
                    {(["student", "alumni"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        role="radio"
                        aria-checked={field.value === r}
                        onClick={() => field.onChange(r)}
                        className={cn(
                          "rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                          field.value === r
                            ? "border-primary bg-primary/8 text-foreground font-medium"
                            : "bg-card text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {r === "student" ? "Current student" : "Alumni"}
                      </button>
                    ))}
                  </div>
                </FormControl>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="displayName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Full name</FormLabel>
                <FormControl>
                  <Input
                    autoComplete="name"
                    placeholder="As it appears in department records"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[1.4fr_1fr]">
            <FormField
              control={form.control}
              name="requestedStudentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Student ID (optional)</FormLabel>
                  <FormControl>
                    <Input
                      className="num"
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
              name="requestedBatch"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{role === "alumni" ? "Graduated" : "Batch"}</FormLabel>
                  <FormControl>
                    <Input
                      inputMode="numeric"
                      className="num"
                      placeholder={role === "alumni" ? "2021" : "2024"}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {method === "email" ? (
            <>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" inputMode="email" {...field} />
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
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" {...field} />
                    </FormControl>
                    <PasswordStrengthMeter password={watchedPassword} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirm password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          ) : null}

          <FormField
            control={form.control}
            name="note"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  Anything the admin should know{" "}
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </FormLabel>
                <FormControl>
                  <Textarea rows={2} placeholder="E.g. changed name since enrolment" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {method === "email" ? (
            <Button type="submit" className="w-full" disabled={!firebaseReady || loading}>
              {auth.busy === "email" ? <Loader2 className="size-4 animate-spin" /> : null}
              Create account
            </Button>
          ) : (
            <GoogleButton
              label="Continue with Google"
              onClick={() => void submitGoogle()}
              busy={auth.busy === "google"}
              disabled={!firebaseReady || loading}
            />
          )}
        </form>
      </Form>
      <OrDivider />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setMethod(method === "email" ? "google" : "email")}
      >
        {method === "email" ? "Use a Google account instead" : "Use email and password instead"}
      </Button>
      {!firebaseReady ? (
        <p className="text-muted-foreground text-center text-xs">
          Account creation is unavailable in this environment.
        </p>
      ) : null}
      <p className="text-muted-foreground text-pretty text-center text-xs">
        Your request is reviewed by a department admin before you get access. We match the student
        ID against department records, and nothing is published without your approval.
      </p>
      <p className="text-muted-foreground text-center text-sm">
        Already registered?{" "}
        <Link href="/sign-in" className="text-primary font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
