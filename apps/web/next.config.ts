import type { NextConfig } from "next";

import { securityHeaders } from "./src/lib/security/headers";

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
  images: {
    formats: ["image/avif", "image/webp"],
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
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
