"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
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
import { PasswordInput } from "@/components/ui/password-input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { AuthError, AuthHeading, GoogleButton, OrDivider } from "./auth-shared";
import { useFirebaseAuth } from "./use-firebase-auth";

const schema = z.object({
  displayName: z.string().trim().min(2).max(120),
  requestedRole: z.enum(["student", "alumni"]),
  requestedStudentId: z.string().trim().min(3).max(40),
  requestedBatch: z.string().trim().min(1).max(20),
  note: z.string().trim().max(600).optional(),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters"),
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
      requestedRole: "student",
      requestedStudentId: "",
      requestedBatch: "",
      note: "",
    },
  });
  const role = form.watch("requestedRole");

  async function submitGoogle() {
    // Validate the profile part only; Google supplies the credentials.
    const ok = await form.trigger([
      "displayName",
      "requestedRole",
      "requestedStudentId",
      "requestedBatch",
      "note",
    ]);
    if (!ok) return;
    const v = form.getValues();
    await auth.withGoogle({
      displayName: v.displayName,
      requestedRole: v.requestedRole,
      requestedStudentId: v.requestedStudentId,
      requestedBatch: v.requestedBatch,
      note: v.note || undefined,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <AuthHeading
        title="Create your account"
        description="For current students and alumni. Teachers and staff receive an invitation link instead."
      />
      <AuthError message={auth.error} />
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((v) =>
            auth.withEmail(v.email, v.password, {
              displayName: v.displayName,
              requestedRole: v.requestedRole,
              requestedStudentId: v.requestedStudentId,
              requestedBatch: v.requestedBatch,
              note: v.note || undefined,
            }),
          )}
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
          <div className="grid grid-cols-[1.4fr_1fr] gap-3">
            <FormField
              control={form.control}
              name="requestedStudentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Student ID</FormLabel>
                  <FormControl>
                    <Input className="num" {...field} />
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
                    <FormDescription>At least 8 characters.</FormDescription>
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
            <Button
              type="submit"
              className="w-full"
              disabled={!firebaseReady || auth.busy !== null}
            >
              {auth.busy === "email" ? <Loader2 className="size-4 animate-spin" /> : null}
              Create account
            </Button>
          ) : (
            <GoogleButton
              label="Continue with Google"
              onClick={() => void submitGoogle()}
              busy={auth.busy === "google"}
              disabled={!firebaseReady || auth.busy !== null}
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
