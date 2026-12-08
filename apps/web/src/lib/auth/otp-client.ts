import "server-only";

import { siteConfig } from "@/config/site";
import { env } from "@/env";
import { AppError, validation } from "@/lib/errors/app-error";

export type OtpServiceConfig = {
  otpUrl: string;
  smtpUser: string | undefined;
  smtpPass: string | undefined;
};

const REQUEST_TIMEOUT_MS = 60_000;
const APP_NAME = `${siteConfig.shortName} Portal`;

function resolveConfig(override?: Partial<OtpServiceConfig>): {
  otpUrl: string;
  smtpUser: string;
  smtpPass: string;
} {
  const otpUrl = (override?.otpUrl ?? env.OTP_URL).replace(/\/+$/, "");
  const smtpUser = override && "smtpUser" in override ? override.smtpUser : env.SMTP_USER;
  const smtpPass = override && "smtpPass" in override ? override.smtpPass : env.SMTP_PASS;
  if (!smtpUser || !smtpPass) {
    throw new AppError("unavailable", "OTP service SMTP credentials are not configured");
  }
  return { otpUrl, smtpUser, smtpPass };
}

async function parseJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await res.json();
    return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Send a 6-digit password-reset OTP email via `notavishek/OTP-service` (`POST /otp/send`).
 * Credentials stay strictly server-side and are never logged or sent to the browser.
 */
export async function sendResetOtp(
  email: string,
  opts: { config?: Partial<OtpServiceConfig>; fetchImpl?: typeof fetch } = {},
): Promise<void> {
  const { otpUrl, smtpUser, smtpPass } = resolveConfig(opts.config);
  const fetchFn = opts.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchFn(`${otpUrl}/otp/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email,
        smtp_user: smtpUser,
        smtp_pass: smtpPass,
        app_name: APP_NAME,
        subject: "Your {app} password reset code",
        message: "Use this 6-digit code to reset your password for {app}:",
        footer:
          "This code expires in 5 minutes. If you didn't request a password reset, you can safely ignore this email.",
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (cause) {
    throw new AppError("unavailable", "Could not reach OTP service", { cause });
  }

  const body = await parseJson(res);
  if (res.ok && body.success === true) return;

  if (res.status === 429) {
    throw new AppError("rate-limited", "OTP service send limit reached");
  }
  if (res.status === 401) {
    throw new AppError("unavailable", "OTP service rejected SMTP credentials");
  }
  if (res.status === 400) {
    throw new AppError("unavailable", "OTP service rejected send payload", {
      context: { upstreamStatus: res.status },
    });
  }
  throw new AppError("unavailable", "OTP service failed to send email", {
    context: { upstreamStatus: res.status },
  });
}

/**
 * Verify a 6-digit password-reset OTP via `notavishek/OTP-service` (`POST /otp/verify`).
 */
export async function verifyResetOtp(
  email: string,
  code: string,
  opts: { config?: Partial<OtpServiceConfig>; fetchImpl?: typeof fetch } = {},
): Promise<{ verified: true }> {
  const { otpUrl, smtpUser } = resolveConfig(opts.config);
  const fetchFn = opts.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchFn(`${otpUrl}/otp/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email,
        smtp_user: smtpUser,
        code,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (cause) {
    throw new AppError("unavailable", "Could not reach OTP service", { cause });
  }

  const body = await parseJson(res);
  if (res.ok && body.verified === true) {
    return { verified: true };
  }

  if (res.status === 429) {
    throw new AppError("rate-limited", "OTP verification locked or rate-limited");
  }
  if (res.status === 400) {
    const upstreamError = typeof body.error === "string" ? body.error : "";
    if (/expired|no otp/i.test(upstreamError)) {
      throw validation({
        code: "This code has expired or is no longer valid. Please request a new code.",
      });
    }
    const attemptsLeft = typeof body.attempts_left === "number" ? body.attempts_left : null;
    if (attemptsLeft !== null && attemptsLeft >= 0) {
      const noun = attemptsLeft === 1 ? "attempt" : "attempts";
      throw validation({
        code: `Incorrect code. ${attemptsLeft} ${noun} remaining.`,
      });
    }
    throw validation({
      code: "Incorrect code. Check your email and try again.",
    });
  }

  throw new AppError("unavailable", "OTP service failed to verify code", {
    context: { upstreamStatus: res.status },
  });
}
