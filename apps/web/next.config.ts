import type { NextConfig } from "next";

import { buildCsp } from "./src/lib/security/csp";
import { securityHeaders } from "./src/lib/security/headers";

const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || "eee_session";

/** Paths middleware always handles; everywhere else anonymous visitors skip it (see middleware.ts). */
const MIDDLEWARE_PATHS =
  "api/|portal|sign-in|sign-up|forgot-password|reset-password|verify-email|invite|projects";

/** Public detail pages whose signed-in view differs (members-only fields, registrations). */
const VIEWER_ROUTES = [
  "/people/:slug((?!students$|alumni$|mentors$|teachers$)[^/]+)",
  "/news/:slug",
  "/events/:slug",
];

/** Query keys that turn a static list page into a filtered, per-request one. */
const LIST_FILTERS: Record<string, string[]> = {
  "/people/students": ["view", "batch", "gender", "supervisor"],
  "/people/alumni": ["view", "batch", "gender", "country"],
  "/people/mentors": ["view", "gender", "country"],
  "/papers": ["author"],
};

const nextConfig: NextConfig = {
  // The e2e dev server gets its own build folder (see playwright.config.ts). Two `next dev`
  // processes sharing one `.next` overwrite each other's chunks and cause hydration mismatches.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  // Browsers get streamed metadata (fast first paint); crawlers and auditors that don't run JS
  // get a blocking <head> with title/description/robots fully resolved.
  htmlLimitedBots:
    /Googlebot|Chrome-Lighthouse|Mediapartners-Google|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti/i,
  transpilePackages: ["@eee/schemas", "@eee/rbac", "@eee/search"],
  experimental: {
    optimizePackageImports: ["lucide-react", "@tanstack/react-table"],
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
  serverExternalPackages: ["firebase-admin", "sharp", "socket.io", "@supabase/supabase-js"],
  outputFileTracingExcludes: {
    "*": [
      "node_modules/@playwright/**",
      "node_modules/playwright/**",
      "node_modules/playwright-core/**",
      "node_modules/typescript/**",
      "node_modules/eslint/**",
      "node_modules/vitest/**",
      "node_modules/@faker-js/**",
      "node_modules/tsx/**",
      "node_modules/@swc/core-win32-*/**",
      "node_modules/@swc/core-darwin-*/**",
      "node_modules/@img/sharp-win32-*/**",
      "node_modules/@img/sharp-darwin-*/**",
      "e2e/**",
      "scripts/**",
    ],
  },
  images: {
    // Uploads are already server-compressed to WebP; serving WebP-only avoids doubling
    // Vercel Image Transformations with costly AVIF encodes, and immutable Supabase keys
    // are safe to cache for 31 days.
    formats: ["image/webp"],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "storage.googleapis.com" },
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "picsum.photos" },
    ],
  },
  async redirects() {
    return [
      { source: "/publications", destination: "/papers", permanent: true },
      { source: "/login", destination: "/sign-in", permanent: true },
    ];
  },
  async rewrites() {
    return {
      // Evaluated by the Vercel router before the CDN cache, so the bare URLs stay cacheable and
      // only signed-in or filtered requests reach the per-request /v/... variants.
      beforeFiles: [
        ...VIEWER_ROUTES.map((source) => ({
          source,
          has: [{ type: "cookie" as const, key: SESSION_COOKIE }],
          destination: `/v${source.replace(/\(.*\)$/, "")}`,
        })),
        ...Object.entries(LIST_FILTERS).flatMap(([path, keys]) =>
          keys.map((key) => ({
            source: path,
            has: [{ type: "query" as const, key }],
            destination: `/v${path}`,
          })),
        ),
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // Static CSP for the anonymous public pages that skip middleware. Middleware sets the
        // policy itself everywhere else, so the two never overlap.
        source: `/((?!${MIDDLEWARE_PATHS}|_next/|_vercel/).*)`,
        missing: [{ type: "cookie", key: "eee_signed_in" }],
        headers: [{ key: "Content-Security-Policy", value: buildCsp(null) }],
      },
    ];
  },
};

export default nextConfig;
