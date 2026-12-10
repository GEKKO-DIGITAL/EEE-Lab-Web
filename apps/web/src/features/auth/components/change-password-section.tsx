"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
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
import { PasswordInput } from "@/components/ui/password-input";
import { changeOwnPasswordRequest } from "@/features/auth/client";
import { AuthError } from "@/features/auth/components/auth-shared";
import { PasswordStrengthMeter } from "@/features/auth/components/password-strength-meter";
import { strongPasswordSchema } from "@/lib/auth/password-policy";

const NETWORK_ERROR = "We couldn't reach the server. Check your connection and try again.";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "Choose a new password different from your current password",
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordSection({
  hasPasswordProvider = true,
}: {
  hasPasswordProvider?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const watchedNewPassword = form.watch("newPassword");

  function handleClose() {
    setOpen(false);
    setError(null);
    form.reset({
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  }

  async function onSubmit(values: ChangePasswordValues) {
    setBusy(true);
    setError(null);
    try {
      const res = await changeOwnPasswordRequest(values);
      if (!res.ok) {
        const fields = res.error.fieldErrors;
        if (fields) {
          let applied = false;
          if (fields.currentPassword) {
            form.setError("currentPassword", { message: fields.currentPassword });
            applied = true;
          }
          if (fields.newPassword) {
            form.setError("newPassword", { message: fields.newPassword });
            applied = true;
          }
          if (fields.confirmPassword) {
            form.setError("confirmPassword", { message: fields.confirmPassword });
            applied = true;
          }
          if (applied) return;
        }
        setError(res.error.description);
        return;
      }

      toast.success("Password updated", {
        description: "Your sign-in password has been changed.",
      });
      handleClose();
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="profile-password-heading"
      className="bg-card grid gap-4 rounded-xl border p-4 sm:gap-5 sm:p-5 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id="profile-password-heading" className="text-sm font-semibold">
          Password
        </h2>
        <p className="text-muted-foreground text-xs">
          Update your portal sign-in password directly while signed in.
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {!hasPasswordProvider ? (
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-muted-foreground text-xs">
              Your account signs in with Google and doesn&apos;t have a password yet. Use Forgot
              password to set one.
            </p>
            <Button type="button" variant="outline" size="sm" className="shrink-0" asChild>
              <Link href="/forgot-password">
                <KeyRound className="size-4" />
                Set a password
              </Link>
            </Button>
          </div>
        ) : !open ? (
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-muted-foreground text-xs">
              Keep your account secure with a strong password. No email code is needed.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                setError(null);
                setOpen(true);
              }}
            >
              <KeyRound className="size-4" />
              Change password
            </Button>
          </div>
        ) : (
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="flex max-w-md flex-col gap-4"
              noValidate
            >
              <AuthError message={error} />

              <FormField
                control={form.control}
                name="currentPassword"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Current password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="current-password" disabled={busy} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="newPassword"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>New password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" disabled={busy} {...field} />
                    </FormControl>
                    <PasswordStrengthMeter password={watchedNewPassword} />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Confirm new password</FormLabel>
                    <FormControl>
                      <PasswordInput autoComplete="new-password" disabled={busy} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button type="submit" size="sm" className="press" disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                  Update password
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={handleClose}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Form>
        )}
      </div>
    </section>
  );
}
