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
    globalThis.__eeeMemorySeeded = import("@/lib/fixtures/seed").then(async ({ seedDatabase }) => {
      await seedDatabase(db, { log: false });
    });
  }
  await globalThis.__eeeMemorySeeded;
  return globalThis.__eeeMemoryDb;
}
