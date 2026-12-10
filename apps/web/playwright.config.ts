import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
// In CI (or when E2E_USE_BUILD=1), boot the pre-built production server (`pnpm start`) so
// routes respond in milliseconds instead of cold-compiling with webpack under parallel workers.
const useBuild = Boolean(process.env.CI) || process.env.E2E_USE_BUILD === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: useBuild ? (process.env.CI ? 4 : 4) : 2,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: useBuild ? `pnpm start -p ${PORT}` : `pnpm dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: useBuild ? 60_000 : 120_000,
    env: {
      ...(useBuild
        ? { NODE_ENV: "production", E2E_DEMO_AUTH: "1" }
        : { NEXT_DIST_DIR: ".next-e2e" }),
      DATA_SOURCE: "memory",
      AUTH_MODE: "demo",
      NEXT_PUBLIC_AUTH_MODE: "demo",
      NEXT_PUBLIC_REALTIME_ENABLED: "true",
      // Lets rate limits stay real in unit tests but not flake parallel Playwright projects.
      E2E_RELAX_RATE_LIMITS: "1",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-e2e-secret",
      NEXT_PUBLIC_SITE_URL: baseURL,
      SESSION_COOKIE_NAME: "eee_session",
      SESSION_MAX_AGE_DAYS: "5",
    },
  },
});
