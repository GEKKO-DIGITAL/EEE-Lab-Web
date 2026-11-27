import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  resolve: {
    // `server-only` is a Next.js marker; resolve to a no-op in unit tests.
    conditions: ["react-server"],
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**"],
    env: {
      SKIP_ENV_VALIDATION: "1",
      DATA_SOURCE: "memory",
      AUTH_MODE: "demo",
      NEXT_PUBLIC_AUTH_MODE: "demo",
      SESSION_SECRET: "test-secret-test-secret-test-secret-test-secret",
    },
    coverage: {
      reporter: ["text", "lcov"],
      include: ["src/**"],
      exclude: ["src/**/*.test.*", "src/test/**"],
    },
  },
});
