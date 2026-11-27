import { baseConfig } from "./base.mjs";

/**
 * Next.js apps extend this and add `eslint-config-next` themselves
 * (it must resolve from the app directory so the plugin can locate `next`).
 */
/** @type {import("eslint").Linter.Config[]} */
export const nextBase = [
  ...baseConfig,
  {
    rules: {
      // Server-only modules must never be imported from client components.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "firebase-admin",
              message: "Import from '@/lib/firebase/admin' (server-only) instead.",
            },
          ],
        },
      ],
    },
  },
];

export default nextBase;
