import type { Metadata } from "next";

import { env, isDemoAuth } from "@/env";
import { DemoRolePicker } from "@/features/auth/components/demo-role-picker";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const firebaseReady = Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY);
  return (
    <div className="flex flex-col gap-8">
      {isDemoAuth ? <DemoRolePicker /> : null}
      <SignInForm firebaseReady={firebaseReady} reason={reason} />
    </div>
  );
}
