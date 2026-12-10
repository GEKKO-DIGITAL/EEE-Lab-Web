import "server-only";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { COLLECTIONS } from "@eee/schemas";

import { siteConfig } from "@/config/site";
import { env } from "@/env";
import { getDb } from "@/lib/db";
import { AppError, validation } from "@/lib/errors/app-error";

/**
 * Self-hosted password-reset OTPs.
 *
 * Codes are generated here, stored only as an HMAC (keyed with SESSION_SECRET) in
 * `otpCodes/{hash(email)}` with an expiry and attempt counter, and emailed through the
 * lab's own SMTP account. SMTP credentials never leave this server (previously they were
 * posted to a third-party OTP microservice on every send).
 */

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
const APP_NAME = `${siteConfig.shortName} Portal`;

type OtpRecord = {
  id: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  createdAt: string;
};

export type OtpMailer = (msg: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) => Promise<void>;

const keyed = (value: string) =>
  createHmac("sha256", env.SESSION_SECRET).update(value).digest("hex");
const recordId = (email: string) => keyed(`otp-id:${email.toLowerCase()}`).slice(0, 40);
const codeHash = (email: string, code: string) => keyed(`otp-code:${email.toLowerCase()}:${code}`);

let cachedMailer: OtpMailer | null = null;

async function smtpMailer(): Promise<OtpMailer> {
  if (cachedMailer) return cachedMailer;
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    throw new AppError("unavailable", "SMTP credentials are not configured");
  }
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  const from = env.SMTP_FROM ?? `${APP_NAME} <${env.SMTP_USER}>`;
  cachedMailer = async (msg) => {
    await transport.sendMail({ from, ...msg });
  };
  return cachedMailer;
}

function otpEmail(code: string) {
  const subject = `Your ${APP_NAME} password reset code`;
  const text = [
    `Use this 6-digit code to reset your password for ${APP_NAME}:`,
    "",
    code,
    "",
    "This code expires in 5 minutes. If you didn't request a password reset, you can safely ignore this email.",
  ].join("\n");
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
<p style="margin:0 0 16px">Use this 6-digit code to reset your password for <strong>${APP_NAME}</strong>:</p>
<p style="font-size:30px;font-weight:700;letter-spacing:8px;margin:0 0 16px">${code}</p>
<p style="margin:0;color:#64748b;font-size:13px">This code expires in 5 minutes. If you didn't request a password reset, you can safely ignore this email.</p>
</div>`;
  return { subject, text, html };
}

/** Generate, store (hashed) and email a fresh 6-digit code; replaces any earlier code. */
export async function sendResetOtp(
  email: string,
  opts: { mailer?: OtpMailer } = {},
): Promise<void> {
  const to = email.toLowerCase();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const db = await getDb();
  const col = db.collection<OtpRecord>(COLLECTIONS.otpCodes);
  const now = Date.now();
  await col.set(recordId(to), {
    codeHash: codeHash(to, code),
    expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
    attempts: 0,
    createdAt: new Date(now).toISOString(),
  });
  const mailer = opts.mailer ?? (await smtpMailer());
  try {
    await mailer({ to, ...otpEmail(code) });
  } catch (cause) {
    await col.delete(recordId(to)).catch(() => undefined);
    throw new AppError("unavailable", "Could not send the reset email", { cause });
  }
}

/** Verify a code: single use, expires after 5 minutes, locks after 5 wrong attempts. */
export async function verifyResetOtp(email: string, code: string): Promise<{ verified: true }> {
  const to = email.toLowerCase();
  const db = await getDb();
  const col = db.collection<OtpRecord>(COLLECTIONS.otpCodes);
  const id = recordId(to);
  const expired = () =>
    validation({ code: "This code has expired or is no longer valid. Please request a new code." });

  const outcome = await db.transaction(async (tx) => {
    const rec = await tx.get(col, id);
    if (!rec) return { kind: "expired" as const };
    if (rec.expiresAt <= new Date().toISOString() || rec.attempts >= OTP_MAX_ATTEMPTS) {
      tx.delete(col, id);
      return { kind: "expired" as const };
    }
    const expected = Buffer.from(rec.codeHash, "hex");
    const actual = Buffer.from(codeHash(to, code.trim()), "hex");
    if (expected.length === actual.length && timingSafeEqual(expected, actual)) {
      tx.delete(col, id);
      return { kind: "ok" as const };
    }
    const attempts = rec.attempts + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) tx.delete(col, id);
    else tx.update(col, id, { attempts });
    return { kind: "wrong" as const, left: OTP_MAX_ATTEMPTS - attempts };
  });

  if (outcome.kind === "ok") return { verified: true };
  if (outcome.kind === "expired") throw expired();
  if (outcome.left <= 0) {
    throw validation({ code: "Too many incorrect attempts. Please request a new code." });
  }
  const noun = outcome.left === 1 ? "attempt" : "attempts";
  throw validation({ code: `Incorrect code. ${outcome.left} ${noun} remaining.` });
}
