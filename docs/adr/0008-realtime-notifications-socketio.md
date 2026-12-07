# ADR 0008 — Real-time Socket.IO Notification System (Student, Teacher, Alumni)

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Students, teachers, and alumni need timely updates across platform events (project submissions and reviews, graduation request decisions and automated Alumni transitions, published news/notices, published/updated/cancelled events, opportunity moderation and applications, published papers, awards, and account approvals/role changes).

Polling the database or re-fetching the full notification list on an interval or window focus would multiply Firestore reads and server load. At the same time, this platform enforces Admin SDK–only Firestore access (ADR 0001), HttpOnly JWT session cookies (ADR 0002), strict privacy (no UIDs/tokens in UI), and deploys `apps/web` to Cloud Run or a Node VPS (ADR 0006).

## Decision

1. **Strict role scope — Student, Alumni, and Teacher only:**
   - Only active `student`, `alumni`, and `teacher` accounts connect to Socket.IO, hydrate notifications, render the topbar `NotificationBell`, or access `/portal/notifications` and `/api/portal/notifications`.
   - `admin`, `superadmin`, `masteradmin`, and `pending` accounts are excluded at route policy, server guard, Socket.IO handshake, and UI levels.
2. **Same-origin custom Node HTTP server (`apps/web/server.ts`) + Socket.IO (`/api/realtime`):**
   - Attaches Socket.IO (`transports: ["websocket"]`, `destroyUpgrade: false`) to the same HTTP server wrapping Next.js so the HttpOnly `eee_session` cookie authenticates handshakes natively with zero client-side token exposure.
   - Server-side handshake validates `Origin` (CSWSH defense), rate limits (`realtime` bucket), verifies the HS256 JWT, re-reads live `users/{uid}` to check `status === "active"`, `sessionVersion`, and `isNotificationRole(role)`, and assigns rooms strictly server-side (`user:<uid>`, `role:<role>`, optional `batch:<norm>`, and up to 20 active upcoming `event:<id>` rooms).
   - Runs in-memory inside the single Node server process with zero external Redis dependency.
3. **Zero-polling client sync & multi-tab coordination:**
   - `PortalLayout` hydrates the latest 20 DTOs + exact unread count once during SSR.
   - Live events push lightweight `NotificationDTO` objects over Socket.IO and merge directly into client state (no server refetch).
   - Reconnect catch-up sends a single `notification:sync` `{ since }` ack on socket connect (covering SSR-to-WebSocket boot gap, leader failover, and reconnects, capped at 50 items with a refreshed `nextCursor` on truncation).
   - Multi-tab coordination uses Web Locks API + `BroadcastChannel` so only 1 leader tab per browser holds an open Socket.IO connection while follower tabs stay synchronized.
4. **Low-cost hybrid persistence (no N-row write amplification):**
   - `userNotifications/{id}` stores direct/small-team notifications with atomic `notificationState/{uid}.directUnreadCount` updates.
   - `broadcastNotifications/{id}` stores 1 single document per role/scoped-group announcement (`targetRooms[]`), paired with `notificationState/{uid}.broadcastReadBefore` and a bounded `readBroadcastIds` list (max 100) so unread counts require only 1 point read + 1 Firestore `.count()` aggregate.
   - Deterministic `sha256(dedupeKey)` document IDs guarantee idempotency across retries.
   - `purgeNotificationsDaily` in `apps/functions` enforces 90-day retention.
5. **Decoupled emitter & scheduled persistence:**
   - Domain Server Actions call `emitDirectNotification`, `emitDirectToPeople`, or `emitBroadcastNotification` (never importing `socket.io`). Persistence always commits before best-effort socket emission.
   - `transitionGraduatedStudentsDaily` writes directly to Firestore (`userNotifications` + `notificationState`) so transitioned students see the welcome notification on their next visit.

## Consequences

- Running `apps/web` requires the custom Node server (`pnpm dev` / `pnpm start`), which uses standard Next.js dev mode rather than `--turbopack` (pure `pnpm dev:next` remains available if sockets are not needed).
- Zero periodic HTTP polling from notification clients and O(1) database writes per department-wide broadcast.
- Role changes (`student -> alumni`), suspensions, and sign-outs immediately disconnect stale sockets and refresh sessions so users never receive notifications for a prior role.
