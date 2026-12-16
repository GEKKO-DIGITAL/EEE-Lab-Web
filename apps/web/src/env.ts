import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * Runtime-validated environment. The app refuses to boot with a bad config.
 *
 * DATA_SOURCE
 *   firestore  - Firebase Admin SDK (production).
 *   memory     - deterministic in-memory fixtures (local UI dev, previews, tests).
 * AUTH_MODE
 *   firebase   - Firebase Auth (email/password + Google) -> app session cookie.
 *   demo       - dev-only role picker that mints a session for a fixture user.
 *                Hard-disabled when NODE_ENV=production.
 */
export const env = createEnv({
  server: {
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATA_SOURCE: z.enum(["firestore", "memory"]).default("memory"),
    AUTH_MODE: z.enum(["firebase", "demo"]).default("demo"),

    /** 32+ random bytes, base64. Signs the app session JWT. */
    SESSION_SECRET: z.string().min(32),
    SESSION_COOKIE_NAME: z.string().default("eee_session"),
    SESSION_MAX_AGE_DAYS: z.coerce.number().int().min(1).max(14).default(5),

    /** Service account JSON (base64) OR rely on GOOGLE_APPLICATION_CREDENTIALS / ADC. */
    FIREBASE_SERVICE_ACCOUNT_BASE64: z.string().optional(),
    FIREBASE_PROJECT_ID: z.string().optional(),
    FIREBASE_STORAGE_BUCKET: z.string().optional(),
    FIRESTORE_EMULATOR_HOST: z.string().optional(),
    FIREBASE_AUTH_EMULATOR_HOST: z.string().optional(),
    FIREBASE_STORAGE_EMULATOR_HOST: z.string().optional(),

    /**
     * Supabase Storage (server only). Required when DATA_SOURCE=firestore for
     * covers, gallery photos and registration proofs. Never expose the service
     * role key to the browser.
     */
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
    SUPABASE_MEDIA_BUCKET: z.string().min(1).default("media"),
    SUPABASE_PROOFS_BUCKET: z.string().min(1).default("proofs"),

    /** Email that the bootstrap script promotes to masteradmin. */
    MASTERADMIN_EMAIL: z.string().email().optional(),

    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

    /** App Check: verify tokens on public POST handlers when set to "true". */
    APP_CHECK_ENFORCE: z
      .string()
      .optional()
      .transform((v) => v === "true"),

    /** Lab SMTP account used to email password-reset codes (credentials stay server-side). */
    SMTP_HOST: z.string().min(1).default("smtp.gmail.com"),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
    SMTP_USER: z.string().email().optional(),
    SMTP_PASS: z.string().min(1).optional(),
    /** Optional From header, e.g. `MRSL Portal <no-reply@example.org>`. */
    SMTP_FROM: z.string().min(3).max(200).optional(),

    /** Optional bibliographic API keys for automatic ISSN -> ISI/Scopus quartile resolution. */
    CLARIVATE_API_KEY: z.string().min(1).optional(),
    ELSEVIER_API_KEY: z.string().min(1).optional(),
    ELSEVIER_INSTTOKEN: z.string().min(1).optional(),
  },
  client: {
    NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
    NEXT_PUBLIC_AUTH_MODE: z.enum(["firebase", "demo"]).default("demo"),
    NEXT_PUBLIC_FIREBASE_API_KEY: z.string().optional(),
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().optional(),
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().optional(),
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: z.string().optional(),
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: z.string().optional(),
    NEXT_PUBLIC_FIREBASE_APP_ID: z.string().optional(),
    NEXT_PUBLIC_RECAPTCHA_SITE_KEY: z.string().optional(),
    NEXT_PUBLIC_USE_AUTH_EMULATOR: z
      .string()
      .optional()
      .transform((v) => v === "true"),
  },
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATA_SOURCE: process.env.DATA_SOURCE,
    AUTH_MODE: process.env.AUTH_MODE,
    SESSION_SECRET: process.env.SESSION_SECRET,
    // Fallbacks match the schema defaults: with SKIP_ENV_VALIDATION (CI) the defaults are not applied.
    SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME || "eee_session",
    SESSION_MAX_AGE_DAYS: process.env.SESSION_MAX_AGE_DAYS || "5",
    FIREBASE_SERVICE_ACCOUNT_BASE64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64,
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    FIREBASE_STORAGE_BUCKET: process.env.FIREBASE_STORAGE_BUCKET,
    FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST,
    FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    FIREBASE_STORAGE_EMULATOR_HOST: process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_MEDIA_BUCKET: process.env.SUPABASE_MEDIA_BUCKET || "media",
    SUPABASE_PROOFS_BUCKET: process.env.SUPABASE_PROOFS_BUCKET || "proofs",
    MASTERADMIN_EMAIL: process.env.MASTERADMIN_EMAIL,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    APP_CHECK_ENFORCE: process.env.APP_CHECK_ENFORCE,
    SMTP_HOST: process.env.SMTP_HOST || undefined,
    SMTP_PORT: process.env.SMTP_PORT || undefined,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_FROM: process.env.SMTP_FROM || undefined,
    SMTP_PASS: process.env.SMTP_PASS,
    CLARIVATE_API_KEY: process.env.CLARIVATE_API_KEY,
    ELSEVIER_API_KEY: process.env.ELSEVIER_API_KEY,
    ELSEVIER_INSTTOKEN: process.env.ELSEVIER_INSTTOKEN,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_AUTH_MODE: process.env.NEXT_PUBLIC_AUTH_MODE,
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_RECAPTCHA_SITE_KEY: process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY,
    NEXT_PUBLIC_USE_AUTH_EMULATOR: process.env.NEXT_PUBLIC_USE_AUTH_EMULATOR,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});

/**
 * Server-only flags. Evaluated lazily-safe: this module is also imported by
 * browser code for `NEXT_PUBLIC_*` values, and t3-env throws if a server
 * variable is touched on the client, so we only read them on the server.
 */
const onServer = typeof window === "undefined";

/**
 * Demo auth is never allowed on hosted production (Vercel) or Firestore mode.
 * Locally or in CI E2E it may run inside a pre-built server (`pnpm start`) only when
 * `E2E_DEMO_AUTH=1` is set alongside `DATA_SOURCE=memory` and `AUTH_MODE=demo`.
 */
const allowE2eDemo =
  process.env.E2E_DEMO_AUTH === "1" &&
  env.DATA_SOURCE === "memory" &&
  !process.env.VERCEL &&
  !process.env.VERCEL_ENV;

export const isDemoAuth =
  onServer && env.AUTH_MODE === "demo" && (env.NODE_ENV !== "production" || allowE2eDemo);
export const isMemoryData = onServer && env.DATA_SOURCE === "memory";
