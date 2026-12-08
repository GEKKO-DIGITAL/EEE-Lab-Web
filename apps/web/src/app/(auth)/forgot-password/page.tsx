import type { Metadata } from "next";

import { env } from "@/env";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm resetReady={Boolean(env.SMTP_USER && env.SMTP_PASS)} />;
}
