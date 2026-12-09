import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Custom server.ts uses webpack dev locally; cap workers to avoid cold-compile stampedes.
  workers: process.env.CI ? 2 : 2,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "on-first-retry", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // E2E uses AUTH_MODE=demo, which is hard-disabled in production builds (NODE_ENV=production),
    // so both local and CI runs boot the dev server with an isolated dist directory.
    command: `pnpm dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      DATA_SOURCE: "memory",
      AUTH_MODE: "demo",
      NEXT_PUBLIC_AUTH_MODE: "demo",
      // Lets rate limits stay real in unit tests but not flake parallel Playwright projects.
      E2E_RELAX_RATE_LIMITS: "1",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-e2e-secret",
      NEXT_PUBLIC_SITE_URL: baseURL,
      SESSION_COOKIE_NAME: "eee_session",
      SESSION_MAX_AGE_DAYS: "5",
    },
  },
});
