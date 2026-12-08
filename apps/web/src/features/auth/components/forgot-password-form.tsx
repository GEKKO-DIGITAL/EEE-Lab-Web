"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CheckCircle2, Circle, Loader2 } from "lucide-react";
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
import {
  evaluatePasswordStrength,
  strongPasswordSchema,
  type PasswordStrengthLevel,
} from "@/lib/auth/password-policy";
import { cn } from "@/lib/utils";

import { confirmPasswordReset, requestPasswordResetOtp, verifyPasswordResetOtp } from "../client";
import { AuthError, AuthHeading } from "./auth-shared";

type Step = "email" | "otp" | "password" | "done";

const RESEND_COOLDOWN_SECONDS = 30;
const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again.";

const emailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

const otpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your email"),
});

const passwordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

const STRENGTH_BAR_TONE: Record<PasswordStrengthLevel, string> = {
  0: "bg-border",
  1: "bg-destructive",
  2: "bg-warning",
  3: "bg-info",
  4: "bg-success",
};

const STRENGTH_TEXT_TONE: Record<PasswordStrengthLevel, string> = {
  0: "text-muted-foreground",
  1: "text-destructive",
  2: "text-warning",
  3: "text-info",
  4: "text-success",
};

const STEPS: Array<{ id: Exclude<Step, "done">; label: string }> = [
  { id: "email", label: "Email" },
  { id: "otp", label: "Verify code" },
  { id: "password", label: "New password" },
];

export function ForgotPasswordForm({ resetReady }: { resetReady: boolean }) {
  const [step, setStep] = useState<Step>("email");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const emailForm = useForm<z.infer<typeof emailSchema>>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });

  const otpForm = useForm<z.infer<typeof otpSchema>>({
    resolver: zodResolver(otpSchema),
    defaultValues: { code: "" },
  });

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });
  const watchedPassword = passwordForm.watch("password");
  const passwordStrength = evaluatePasswordStrength(watchedPassword);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  async function submitEmail({ email }: z.infer<typeof emailSchema>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await requestPasswordResetOtp(email);
      if (!res.ok) {
        if (res.error.fieldErrors?.email) {
          emailForm.setError("email", { message: res.error.fieldErrors.email });
        } else {
          setError(res.error.description);
        }
        return;
      }
      setVerifiedEmail(res.data.email);
      otpForm.reset({ code: "" });
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep("otp");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (!verifiedEmail || resending || resendCooldown > 0) return;
    setResending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await requestPasswordResetOtp(verifiedEmail);
      if (!res.ok) {
        setError(res.error.fieldErrors?.email ?? res.error.description);
        return;
      }
      otpForm.reset({ code: "" });
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice("A new 6-digit code has been sent to your email.");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setResending(false);
    }
  }

  async function submitOtp({ code }: z.infer<typeof otpSchema>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await verifyPasswordResetOtp(verifiedEmail, code);
      if (!res.ok) {
        if (res.error.fieldErrors?.code) {
          otpForm.setError("code", { message: res.error.fieldErrors.code });
        } else if (res.error.fieldErrors?.email) {
          setStep("email");
          emailForm.setError("email", { message: res.error.fieldErrors.email });
        } else {
          setError(res.error.description);
        }
        return;
      }
      passwordForm.reset({ password: "", confirmPassword: "" });
      setStep("password");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function submitPassword({ password }: z.infer<typeof passwordSchema>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await confirmPasswordReset(password);
      if (!res.ok) {
        if (res.error.fieldErrors?.password) {
          passwordForm.setError("password", { message: res.error.fieldErrors.password });
        } else if (res.error.code === "unauthenticated") {
          setStep("email");
          setError(res.error.description);
        } else {
          setError(res.error.description);
        }
        return;
      }
      setStep("done");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  if (step === "done") {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="bg-success/12 text-success flex size-12 items-center justify-center rounded-full">
          <CheckCircle2 className="size-6" />
        </span>
        <AuthHeading
          title="Password updated"
          description="Your password has been reset and previous sessions were signed out. Sign in with your new password."
        />
        <Button className="w-full" asChild>
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </div>
    );
  }

  const activeIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="flex flex-col gap-6">
      <ol aria-label="Password reset steps" className="grid grid-cols-3 gap-2 text-xs">
        {STEPS.map((item, idx) => {
          const isCurrent = idx === activeIndex;
          const isDone = idx < activeIndex;
          return (
            <li
              key={item.id}
              aria-current={isCurrent ? "step" : undefined}
              className="flex flex-col gap-1.5"
            >
              <span
                className={cn(
                  "h-1 rounded-full transition-colors",
                  isCurrent || isDone ? "bg-primary" : "bg-border",
                )}
              />
              <span
                className={cn(
                  "truncate",
                  isCurrent
                    ? "text-foreground font-medium"
                    : isDone
                      ? "text-muted-foreground"
                      : "text-muted-foreground/70",
                )}
              >
                {idx + 1}. {item.label}
              </span>
            </li>
          );
        })}
      </ol>

      {step === "email" ? (
        <>
          <AuthHeading
            title="Reset your password"
            description="Enter the email address registered with your portal account and we'll send a 6-digit verification code."
          />
          <AuthError message={error} />
          <Form {...emailForm}>
            <form
              onSubmit={emailForm.handleSubmit(submitEmail)}
              className="flex flex-col gap-4"
              noValidate
            >
              <FormField
                control={emailForm.control}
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
              <Button type="submit" className="w-full" disabled={!resetReady || busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                Send verification code
              </Button>
            </form>
          </Form>
          {!resetReady ? (
            <p className="text-muted-foreground text-center text-xs">
              Password reset is unavailable in this environment.
            </p>
          ) : null}
        </>
      ) : null}

      {step === "otp" ? (
        <>
          <AuthHeading
            title="Enter verification code"
            description={`We sent a 6-digit code to ${verifiedEmail}. It expires in 5 minutes.`}
          />
          <AuthError message={error} />
          {notice ? (
            <p role="status" className="text-success text-sm">
              {notice}
            </p>
          ) : null}
          <Form {...otpForm}>
            <form
              onSubmit={otpForm.handleSubmit(submitOtp)}
              className="flex flex-col gap-4"
              noValidate
            >
              <FormField
                control={otpForm.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>6-digit code</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        className="num text-center text-lg tracking-[0.4em]"
                        {...field}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D+/g, "").slice(0, 6);
                          field.onChange(digits);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={busy || resending}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                Verify code
              </Button>
            </form>
          </Form>
          <div className="flex items-center justify-between gap-2 text-sm">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-2"
              disabled={busy || resending}
              onClick={() => {
                setError(null);
                setNotice(null);
                emailForm.setValue("email", verifiedEmail);
                setStep("email");
              }}
            >
              Use a different email
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="px-2"
              disabled={busy || resending || resendCooldown > 0}
              onClick={() => void resendCode()}
            >
              {resending ? <Loader2 className="size-3.5 animate-spin" /> : null}
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
            </Button>
          </div>
        </>
      ) : null}

      {step === "password" ? (
        <>
          <AuthHeading
            title="Choose a new password"
            description={`Create a new password for ${verifiedEmail}.`}
          />
          <AuthError message={error} />
          <Form {...passwordForm}>
            <form
              onSubmit={passwordForm.handleSubmit(submitPassword)}
              className="flex flex-col gap-4"
              noValidate
            >
              <FormField
                control={passwordForm.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" {...field} />
                    </FormControl>
                    <div className="flex flex-col gap-2 pt-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Password strength</span>
                        {passwordStrength.level > 0 ? (
                          <span
                            aria-live="polite"
                            className={cn(
                              "font-medium",
                              STRENGTH_TEXT_TONE[passwordStrength.level],
                            )}
                          >
                            {passwordStrength.label}
                          </span>
                        ) : null}
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Password strength"
                        aria-valuemin={0}
                        aria-valuemax={4}
                        aria-valuenow={passwordStrength.level}
                        aria-valuetext={passwordStrength.label || "Empty"}
                        className="grid grid-cols-4 gap-1.5"
                      >
                        {[1, 2, 3, 4].map((segment) => (
                          <span
                            key={segment}
                            className={cn(
                              "h-1.5 rounded-full transition-colors duration-200",
                              passwordStrength.level >= segment
                                ? STRENGTH_BAR_TONE[passwordStrength.level]
                                : "bg-border",
                            )}
                          />
                        ))}
                      </div>
                      <ul className="grid grid-cols-1 gap-1 pt-0.5 text-xs sm:grid-cols-2">
                        {passwordStrength.rules.map((rule) => (
                          <li
                            key={rule.id}
                            className={cn(
                              "flex items-center gap-1.5 transition-colors",
                              rule.met ? "text-success" : "text-muted-foreground",
                            )}
                          >
                            {rule.met ? (
                              <Check className="size-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Circle className="size-3 shrink-0 opacity-60" aria-hidden="true" />
                            )}
                            <span>{rule.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={passwordForm.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirm new password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                Reset password
              </Button>
            </form>
          </Form>
        </>
      ) : null}

      <p className="text-muted-foreground text-center text-sm">
        <Link href="/sign-in" className="text-primary font-medium hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
