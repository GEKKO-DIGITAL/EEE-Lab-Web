import "server-only";

import { env } from "@/env";

import { MemoryDb } from "./memory";
import type { Db } from "./types";

export * from "./types";
export * from "./cursor";

declare global {
  var __eeeMemoryDb: MemoryDb | undefined;
  var __eeeMemorySeeded: Promise<void> | undefined;
}

let firestoreDb: Db | undefined;

/**
 * Returns the process-wide Db. The memory store survives HMR via globalThis
 * and is seeded once with deterministic fixtures.
 */
export async function getDb(): Promise<Db> {
  if (env.DATA_SOURCE === "firestore") {
    if (!firestoreDb) {
      const [{ FirestoreDb }, { adminFirestore }] = await Promise.all([
        import("./firestore"),
        import("@/lib/firebase/admin"),
      ]);
      firestoreDb = new FirestoreDb(adminFirestore);
    }
    return firestoreDb;
  }

  globalThis.__eeeMemoryDb ??= new MemoryDb();
  if (!globalThis.__eeeMemorySeeded) {
    const db = globalThis.__eeeMemoryDb;
    globalThis.__eeeMemorySeeded = Promise.all([
      import("@/lib/fixtures/seed"),
      import("@/lib/fixtures/lab-dataset"),
    ]).then(async ([{ seedDatabase }, { buildLabDataset }]) => {
      const allowE2eDemo =
        process.env.E2E_DEMO_AUTH === "1" && !process.env.VERCEL && !process.env.VERCEL_ENV;
      const isLocalDemo =
        env.AUTH_MODE === "demo" && (env.NODE_ENV !== "production" || allowE2eDemo);
      const dataset = buildLabDataset({ localAccounts: isLocalDemo });
      if (isLocalDemo && env.MASTERADMIN_EMAIL) {
        const master = dataset.users.find((u) => u.uid === "demo-masteradmin");
        if (master) master.email = env.MASTERADMIN_EMAIL.toLowerCase();
      }
      await seedDatabase(db, {
        log: false,
        dataset,
      });
    });
  }
  await globalThis.__eeeMemorySeeded;
  return globalThis.__eeeMemoryDb;
}
