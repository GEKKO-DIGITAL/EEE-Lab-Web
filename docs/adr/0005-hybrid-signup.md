# ADR 0005 — Hybrid sign-up: self-registration for students/alumni, invites for staff

**Status:** accepted

## Context

Students and alumni number in the thousands and churn every semester; teachers and admins are few and must be trusted. Open sign-up for everyone invites impersonation; invite-only for everyone is an admin burden.

## Decision

- Anyone may sign up (email/password or Google). New accounts get role `pending` and can only see `/portal/pending`.
- Admins review registrations in **Admin → Registrations**, choose `student` or `alumni`, and link the account to a `people` record (suggested by student ID / email match) or create one. Approval bumps nothing else; the next request sees the new role via the session guard.
- `teacher`, `admin` and `superadmin` accounts are created only through invites (`invites` collection: hashed single-use token, role, expiry, created-by). Superadmins create invites; the link is displayed once. Accepting at `/invite/[token]` requires signing in with the invited email.
- `masteradmin` is bootstrapped out-of-band (`pnpm bootstrap:masteradmin`) and transferred only by a master admin.
- Rejected registrations keep the Auth account but mark the user `rejected` with a reason the user can see; Cloud Function `onAuthUserDeleted` cleans up if the Auth user is removed.

## Consequences

- Low friction for the large population, strong control for privileged roles.
- Identity is decoupled from login: the `people` directory stays complete even for members who never sign up.
- Invite links are secrets; they are never logged or shown again after creation, and `cleanupInvitesDaily` removes stale ones.
