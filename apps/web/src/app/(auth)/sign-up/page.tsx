import type { Metadata } from "next";

import { env, isDemoAuth } from "@/env";
import { DemoRolePicker } from "@/features/auth/components/demo-role-picker";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignUpPage() {
  const firebaseReady = Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY);
  return (
    <div className="flex flex-col gap-8">
      {isDemoAuth ? <DemoRolePicker /> : null}
      <SignUpForm firebaseReady={firebaseReady} />
    </div>
  );
}
