"use client";

import { Suspense } from "react";
import { unstable_createAdapterProvider as createAdapterProvider } from "nuqs/adapters/custom";

const EMPTY = new URLSearchParams();

/** A nuqs adapter that always reports an empty query string, so it never calls `useSearchParams`. */
const DefaultQueryAdapter = createAdapterProvider(() => ({
  searchParams: EMPTY,
  updateUrl: () => {},
  getSearchParamsSnapshot: () => EMPTY,
}));

/**
 * Lets a URL-filtered list (nuqs `useQueryStates`) live on a static/ISR page without losing its
 * server HTML.
 *
 * On a static page, `useSearchParams` bails out to client rendering up to the nearest Suspense
 * boundary, which would put only a skeleton in the cached HTML. Here the fallback renders the same
 * list with default (empty) filters, so the prerendered HTML holds the real first page for
 * crawlers and first paint. The browser then swaps in the live, URL-aware version.
 */
export function PrerenderedQueryList({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DefaultQueryAdapter>{children}</DefaultQueryAdapter>}>{children}</Suspense>
  );
}
