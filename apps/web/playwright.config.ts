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
    command: process.env.CI ? `pnpm start -p ${PORT}` : `pnpm dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // Locally the e2e dev server must not share `.next` with the dev server on :3000.
      // CI runs `next start` on the regular build output.
      ...(process.env.CI ? {} : { NEXT_DIST_DIR: ".next-e2e" }),
      DATA_SOURCE: "memory",
      AUTH_MODE: "demo",
      NEXT_PUBLIC_AUTH_MODE: "demo",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "e2e-secret-e2e-secret-e2e-secret-e2e-secret",
      NEXT_PUBLIC_SITE_URL: baseURL,
    },
  },
});
