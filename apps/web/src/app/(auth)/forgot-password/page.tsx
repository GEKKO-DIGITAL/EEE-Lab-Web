import type { Metadata } from "next";

import { env } from "@/env";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm firebaseReady={Boolean(env.NEXT_PUBLIC_FIREBASE_API_KEY)} />;
}
