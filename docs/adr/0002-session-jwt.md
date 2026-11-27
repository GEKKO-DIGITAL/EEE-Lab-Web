# ADR 0002 — HttpOnly session JWT with role claims and a session version

**Status:** accepted

## Context

Middleware must decide, on every request and at the edge, whether a route is public, requires sign-in, requires approval, or requires a role. Verifying a Firebase ID token in middleware needs Google's public keys and adds latency; reading Firestore from middleware is not possible with the Admin SDK on the edge runtime.

## Decision

- The client signs in with Firebase Auth and posts the ID token to `POST /api/auth/session`. The server verifies it with the Admin SDK, loads `users/{uid}`, and issues a compact JWT (`jose`, HS256, `SESSION_SECRET`) in an HttpOnly, Secure, SameSite=Lax cookie.
- The JWT carries `uid`, `role`, `status`, `sessionVersion` and a short expiry; it is re-issued server-side on activity (`/api/auth/refresh`) up to `SESSION_MAX_AGE_DAYS`.
- Role is also mirrored into Firebase custom claims so Cloud Functions and future callable endpoints see the same source of truth.
- `middleware.ts` only verifies the signature and applies `decideRoute` from `@eee/rbac`. Server guards (`requireUser`, `requireRole`, …) re-check the live `users` document for sensitive actions and compare `sessionVersion`.
- Any role change, suspension or "sign out everywhere" increments `sessionVersion`, invalidating all existing cookies.

## Consequences

- Route decisions are a single HMAC verification at the edge; no network calls.
- A compromised cookie is bounded by expiry and `sessionVersion`; rotating `SESSION_SECRET` signs everyone out.
- Demo mode (ADR 0004) can mint the same cookie without Firebase, which keeps the whole portal testable offline.
