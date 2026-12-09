# OTP Password Reset & Firebase Integration

This document explains how the portal's **Forgot password** flow integrates [notavishek/OTP-service](https://github.com/notavishek/OTP-service) with **Firebase Firestore** and **Firebase Auth** (server-side Admin SDK only).

---

## 1. End-to-End Flow

When a user clicks **Forgot password?** on `/sign-in` (or visits `/forgot-password`), they go through a 3-step chain:

```text
Browser (/forgot-password)          Next.js Server (Admin SDK)                External Services
──────────────────────────          ──────────────────────────                ─────────────────
1. Enter email
   POST /api/auth/password-reset/request
                                ──► Firestore `users` lookup by email
                                    (if missing → 422 "valid email required")
                                    (if suspended → 403)
                                ──► POST ${OTP_URL}/otp/send ───────────────► OTP-service → Gmail SMTP
                                ◄── { ok: true, data: { email } }

2. Enter 6-digit OTP
   POST /api/auth/password-reset/verify
                                ──► Re-check Firestore `users`
                                ──► POST ${OTP_URL}/otp/verify ─────────────► OTP-service (single-use, 5m TTL)
                                ──► Mint 10m HS256 HttpOnly cookie
                                    `eee_pw_reset` ({ uid, email, sv })
                                ◄── { ok: true }

3. Enter new password
   POST /api/auth/password-reset/confirm
                                ──► Verify `eee_pw_reset` cookie + `sv` match
                                ──► adminAuth.updateUser(uid, { password }) ► Firebase Auth
                                ──► Add "password" to `users.providers`
                                ──► revokeAllSessions(uid)
                                      • bumps `users.sessionVersion`
                                      • revokes Firebase refresh tokens
                                      • disconnects active Socket.IO sessions
                                ──► Clear `eee_pw_reset` & `eee_session`
                                ──► Write `auditLogs` (`auth.password-reset`)
                                ◄── { ok: true } → Sign in with new password
```

---

## 2. Environment Variables

Add these to `apps/web/.env.local` locally and to your hosting environment (Vercel / Cloud Run). Never commit real credentials to git.

### OTP Service (server-only)

| Variable    | Required | Example / Default                       | Notes                                                             |
| ----------- | -------- | --------------------------------------- | ----------------------------------------------------------------- |
| `OTP_URL`   | No       | `https://otp-service-dun.vercel.app`    | Base URL of the deployed `OTP-service` instance                   |
| `SMTP_USER` | Yes      | `your-lab-sender@gmail.com`             | Dedicated Gmail address used to send reset codes                  |
| `SMTP_PASS` | Yes      | `xxxxxxxxxxxxxxxx` (16-letter App Pass) | Gmail App Password from Google Account → Security → App Passwords |

If `SMTP_USER` or `SMTP_PASS` is unset, `/forgot-password` disables submission and displays a friendly unavailable notice.

### Firebase & Runtime Mode (production / dev Firebase)

| Variable                          | Value for Firebase                     | Notes                                                            |
| --------------------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| `DATA_SOURCE`                     | `firestore`                            | Reads/writes `users` and `auditLogs` in Firestore via Admin SDK  |
| `AUTH_MODE`                       | `firebase`                             | Updates the user's password via `adminAuth.updateUser`           |
| `NEXT_PUBLIC_AUTH_MODE`           | `firebase`                             | Shows email/Google sign-in on `/sign-in`                         |
| `SESSION_SECRET`                  | 48+ random bytes (base64)              | Signs both `eee_session` and the 10-minute `eee_pw_reset` cookie |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | Base64 service account JSON            | Or configure `GOOGLE_APPLICATION_CREDENTIALS` / ADC              |
| `FIREBASE_PROJECT_ID`             | e.g. `eee-lab-web-dev` / `eee-lab-web` | Must match the project holding `users` and Firebase Auth         |
| `NEXT_PUBLIC_FIREBASE_*`          | Web app config                         | Used by `/sign-in` after password reset                          |

### Optional Hardening

| Variable                       | Notes                                                                       |
| ------------------------------ | --------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL/TOKEN` | Shared rate limiting across serverless instances (in-memory fallback unset) |
| `APP_CHECK_ENFORCE`            | Set `"true"` to require valid `x-firebase-appcheck` tokens on reset routes  |

---

## 3. Firebase Requirements & Behavior

- **Admin SDK only (deny-all rules stay unchanged):** All DB lookups and password updates run inside Next.js Route Handlers via `firebase-admin`. You do **not** need to loosen `firebase/firestore.rules`.
- **Firestore indexes:** `getUserByEmail` queries `users` with a single equality filter (`email == email.toLowerCase()`), which uses Firestore's built-in automatic single-field index. No new composite index is required.
- **Email casing:** Emails in `users/{uid}` are stored lowercase (`signInWithIdToken` normalizes on creation). Incoming reset emails are trimmed and lowercased before querying.
- **UID alignment:** The reset service looks up `users` by email and passes `user.uid` to `adminAuth.updateUser(user.uid, { password })`. Make sure every Firestore `users/{uid}` document ID matches its Firebase Auth UID (standard for accounts created via `/sign-up`, `/invite`, `bootstrap:masteradmin`, and `create-test-accounts`).
- **Account statuses & providers:**
  - **Unknown email:** Rejected at Step 1 with HTTP `422` and an inline field error asking for a valid registered email. No OTP is sent.
  - **`suspended` account:** Rejected with HTTP `403` (`suspended`). No OTP is sent.
  - **`pending` account:** Allowed to reset password (still lands on `/portal/pending` on sign-in until approved).
  - **Google-only user:** Calling `adminAuth.updateUser(uid, { password })` enables email/password sign-in on that Firebase Auth account, and `"password"` is appended to `users/{uid}.providers`.
- **Single-use reset cookie (`eee_pw_reset`):**
  - Scoped to `Path=/api/auth/password-reset`, `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Max-Age=600` (10 minutes).
  - Uses audience `eee-password-reset` and `purpose: "password-reset"` so normal session cookies can never be accepted as reset tokens (and vice versa).
  - Embeds the user's current `sessionVersion` (`sv`). Completing Step 3 calls `revokeAllSessions(uid)`, incrementing `sessionVersion` in Firestore and revoking Firebase refresh tokens — automatically invalidating any replay of the reset cookie across all server instances.
- **Audit log:** Each completed reset writes an entry to `auditLogs` with `action: "auth.password-reset"`, `targetType: "user"`, and the user's display name.

---

## 4. Rate Limiting & Abuse Controls

- **App layer (`apps/web/src/lib/security/rate-limit.ts`):**
  - `auth` bucket: 10 requests / minute per IP on `/request`, `/verify`, and `/confirm`.
  - `passwordReset` bucket: 5 requests / 10 minutes per normalized email on `/request`.
- **OTP-service layer:**
  - 5 sends per recipient per 15 minutes.
  - 5 wrong code guesses invalidate the active OTP; 15 wrong guesses in 24 hours lock that `smtp_user + recipient` pair (`429`).
- **Response headers:** All three routes return `Cache-Control: no-store` and standard JSON `ActionResult` envelopes (never leaking UIDs, tokens, or raw SDK errors).

---

## 5. Testing Locally

### A. Against Firebase (`eee-lab-web-dev` or Emulators)

1. Put your dev Firebase credentials in `apps/web/.env.local` with `DATA_SOURCE=firestore`, `AUTH_MODE=firebase`, `NEXT_PUBLIC_AUTH_MODE=firebase`.
2. Add `OTP_URL`, `SMTP_USER`, and `SMTP_PASS`.
3. Run `pnpm dev` and visit `http://localhost:3000/forgot-password`.
4. Verify:
   - An unregistered email is rejected inline on Step 1.
   - A registered email in Firestore `users` receives a 6-digit code.
   - An incorrect code displays remaining attempts.
   - The valid code unlocks Step 3, updates the password in Firebase Auth, signs out prior sessions, and lets you sign in at `/sign-in` with the new password.

### B. Local In-Memory DB (no Firebase required)

1. Use `DATA_SOURCE=memory`, `AUTH_MODE=demo`, `NEXT_PUBLIC_AUTH_MODE=demo` in `apps/web/.env.local`.
2. Set `OTP_URL`, `SMTP_USER`, `SMTP_PASS`, and set `MASTERADMIN_EMAIL=<your-test-inbox@gmail.com>`.
   - In non-production `memory` + `demo` mode, `MASTERADMIN_EMAIL` replaces the default `masteradmin@local.test` address in the local `users` collection so you can test real OTP email delivery without touching Firebase.
3. Run `pnpm dev` and test at `http://localhost:3000/forgot-password`.

### C. Automated Unit Tests

```bash
pnpm --filter @eee/web test -- src/lib/auth/password-reset-token.test.ts src/lib/auth/otp-client.test.ts src/features/auth/password-reset.test.ts
```

---

## 6. Key Files

| File                                                                                                                  | Responsibility                                                                                        |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `apps/web/src/env.ts`                                                                                                 | Validates `OTP_URL`, `SMTP_USER`, `SMTP_PASS` (server-only)                                           |
| `apps/web/src/lib/auth/otp-client.ts`                                                                                 | Server-only HTTP client for `OTP-service` (`/otp/send`, `/otp/verify`)                                |
| `apps/web/src/lib/auth/password-reset-token.ts`                                                                       | HS256 JWT helpers for the `eee_pw_reset` HttpOnly cookie                                              |
| `apps/web/src/features/auth/password-reset.ts`                                                                        | 3-step orchestration (DB check, OTP verify, Firebase Auth password update, session revocation, audit) |
| `apps/web/src/app/api/auth/password-reset/{request,verify,confirm}/route.ts`                                          | Rate-limited, Zod-validated public API endpoints                                                      |
| `apps/web/src/features/auth/client.ts`                                                                                | Browser fetch helpers with App Check header                                                           |
| `apps/web/src/app/(auth)/forgot-password/page.tsx` & `apps/web/src/features/auth/components/forgot-password-form.tsx` | 3-step password reset UI                                                                              |
