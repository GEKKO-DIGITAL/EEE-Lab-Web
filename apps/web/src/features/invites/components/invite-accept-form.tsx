"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { AuthError, GoogleButton, OrDivider } from "@/features/auth/components/auth-shared";
import { AuthStatusOverlay } from "@/features/auth/components/auth-status-overlay";
import { PasswordStrengthMeter } from "@/features/auth/components/password-strength-meter";
import { useFirebaseAuth } from "@/features/auth/components/use-firebase-auth";
import { acceptInviteDemoAction } from "@/features/invites/actions";
import { strongPasswordSchema } from "@/lib/auth/password-policy";

const schema = z.object({
  displayName: z.string().trim().max(120),
  password: z.string().min(1, "Enter your password"),
  confirmPassword: z.string(),
});
type Values = z.infer<typeof schema>;

export function InviteAcceptForm({
  token,
  email,
  firebaseReady,
  demo,
}: {
  token: string;
  email: string;
  firebaseReady: boolean;
  demo: boolean;
}) {
  const auth = useFirebaseAuth("sign-up", { invite: token });
  const [mode, setMode] = useState<"create" | "existing">("create");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: "", password: "", confirmPassword: "" },
  });
  const watchedPassword = form.watch("password");

  async function submit(v: Values) {
    if (mode === "create") {
      if (v.displayName.length < 2) {
        form.setError("displayName", { message: "Enter your name" });
        return;
      }
      const pw = strongPasswordSchema.safeParse(v.password);
      if (!pw.success) {
        form.setError("password", {
          message: pw.error.issues[0]?.message ?? "Use a stronger password",
        });
        return;
      }
      if (v.password !== v.confirmPassword) {
        form.setError("confirmPassword", { message: "Passwords do not match" });
        return;
      }
    }
    // Existing Firebase account: plain sign-in; the invite token rides along in the exchange.
    if (mode === "existing")
      return auth.withEmail(email, v.password, undefined, { mode: "sign-in" });
    return auth.withEmail(email, v.password, undefined, {
      mode: "sign-up",
      displayName: v.displayName,
    });
  }

  const loading = auth.busy !== null || auth.redirecting;

  return (
    <div className="flex flex-col gap-5">
      <AuthStatusOverlay
        open={auth.redirecting}
        title="Opening your portal…"
        description="Your invite has been accepted."
      />
      <AuthError message={auth.error} />
      {demo ? <DemoAccept token={token} /> : null}
      <GoogleButton
        onClick={() => void auth.withGoogle()}
        busy={auth.busy === "google"}
        disabled={!firebaseReady || loading}
        label="Continue with Google"
      />
      <OrDivider />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <FormItem>
            <FormLabel>Email</FormLabel>
            <Input value={email} readOnly disabled className="num" />
          </FormItem>
          {mode === "create" ? (
            <FormField
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full name</FormLabel>
                  <FormControl>
                    <Input autoComplete="name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{mode === "create" ? "Choose a password" : "Password"}</FormLabel>
                <FormControl>
                  <PasswordInput
                    autoComplete={mode === "create" ? "new-password" : "current-password"}
                    {...field}
                  />
                </FormControl>
                {mode === "create" ? <PasswordStrengthMeter password={watchedPassword} /> : null}
                <FormMessage />
              </FormItem>
            )}
          />
          {mode === "create" ? (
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
          ) : null}
          <Button type="submit" className="w-full" disabled={!firebaseReady || loading}>
            {auth.busy === "email" || auth.redirecting ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            {mode === "create" ? "Create account and accept" : "Sign in and accept"}
          </Button>
        </form>
      </Form>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={loading}
        onClick={() => setMode(mode === "create" ? "existing" : "create")}
      >
        {mode === "create"
          ? "I already have a password for this email"
          : "I need to create a password"}
      </Button>
      {!firebaseReady && !demo ? (
        <p className="text-muted-foreground text-center text-xs">
          Sign-in is unavailable in this environment.
        </p>
      ) : null}
    </div>
  );
}

function DemoAccept({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  return (
    <section className="border-copper/50 bg-copper/5 flex flex-col gap-3 rounded-xl border border-dashed p-4">
      <p className="text-sm font-medium">Demo mode</p>
      <p className="text-muted-foreground text-xs">
        No Firebase project is configured. Accept the invite with a sample account instead.
      </p>
      <div className="flex gap-2">
        <Input
          placeholder="Your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="bg-card"
        />
        <Button
          type="button"
          disabled={pending || name.trim().length < 2}
          onClick={() =>
            start(async () => {
              setError(null);
              const res = await acceptInviteDemoAction({ token, displayName: name.trim() });
              if (!res.ok) return setError(res.error.description);
              router.replace(res.data.redirectTo);
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Accept
        </Button>
      </div>
      <AuthError message={error} />
    </section>
  );
}
