import "server-only";

import type { SessionUser } from "@eee/schemas";

/**
 * How a public page learns who is looking at it.
 *
 * Anonymous visitors get the ISR-cached page, rendered with `anonymousViewer` so it never reads
 * cookies and the Vercel CDN can serve it without invoking a function. Requests that carry a
 * session cookie are rewritten in `next.config.ts` to the matching `/v/...` route, which renders
 * per request with the real `getViewer`.
 */
export type LoadViewer = () => Promise<SessionUser | null>;

export const anonymousViewer: LoadViewer = async () => null;
