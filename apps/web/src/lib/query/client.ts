import { defaultShouldDehydrateQuery, isServer, QueryClient } from "@tanstack/react-query";

/**
 * QueryClient factory shared by the browser provider and server-side prefetching.
 *
 * - staleTime 120s: navigating back to a list never re-fetches immediately.
 * - gcTime 10min: paginated pages stay cached while the user browses.
 * - No refetch on window focus: portals are not live dashboards; it avoids flicker.
 */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 2 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          // Never retry 4xx-style errors surfaced by our action layer.
          if (typeof error === "object" && error && "status" in error) {
            const status = Number((error as { status?: unknown }).status);
            if (status >= 400 && status < 500) return false;
          }
          return failureCount < 2;
        },
      },
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

/** Returns a stable client on the browser, a fresh one per request on the server. */
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}
