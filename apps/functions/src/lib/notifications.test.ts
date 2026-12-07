import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, Record<string, unknown>>();
const failForDocIds = new Set<string>();

function makeDocRef(col: string, id: string) {
  const key = `${col}/${id}`;
  return {
    key,
    col,
    id,
  };
}

type DocRef = ReturnType<typeof makeDocRef>;

const fakeDb = {
  collection(col: string) {
    return {
      doc(id: string) {
        return makeDocRef(col, id);
      },
      where(field: string, op: string, value: string) {
        let maxCount = Infinity;
        const query = {
          orderBy() {
            return query;
          },
          limit(n: number) {
            maxCount = n;
            return query;
          },
          async get() {
            const prefix = `${col}/`;
            const matched: Array<{ ref: DocRef; data: () => Record<string, unknown> }> = [];
            for (const [key, data] of store.entries()) {
              if (!key.startsWith(prefix)) continue;
              const v = data[field];
              if (op === "<" && typeof v === "string" && v < value) {
                const id = key.slice(prefix.length);
                matched.push({ ref: makeDocRef(col, id), data: () => data });
              }
            }
            const docs = matched.slice(0, maxCount);
            return { empty: docs.length === 0, size: docs.length, docs };
          },
        };
        return query;
      },
    };
  },
  async runTransaction<T>(
    fn: (tx: {
      get: (
        ref: DocRef,
      ) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
      set: (ref: DocRef, data: Record<string, unknown>) => void;
      update: (ref: DocRef, patch: Record<string, unknown>) => void;
    }) => Promise<T>,
  ): Promise<T> {
    const writes: Array<() => void> = [];
    const tx = {
      async get(ref: DocRef) {
        if (failForDocIds.has(ref.id)) {
          throw new Error("simulated transaction read failure");
        }
        const val = store.get(ref.key);
        return {
          exists: val !== undefined,
          data: () => val,
        };
      },
      set(ref: DocRef, data: Record<string, unknown>) {
        writes.push(() => {
          store.set(ref.key, { ...data });
        });
      },
      update(ref: DocRef, patch: Record<string, unknown>) {
        writes.push(() => {
          const cur = store.get(ref.key) ?? {};
          const next = { ...cur };
          for (const [k, v] of Object.entries(patch)) {
            if (typeof v === "object" && v !== null && "__increment" in v) {
              const inc = (v as { __increment: number }).__increment;
              next[k] = (typeof cur[k] === "number" ? cur[k] : 0) + inc;
            } else {
              next[k] = v;
            }
          }
          store.set(ref.key, next);
        });
      },
    };
    const result = await fn(tx);
    for (const w of writes) w();
    return result;
  },
};

vi.mock("./admin", () => ({
  db: () => fakeDb,
  commitInChunks: async (ops: Array<(batch: { delete: (ref: DocRef) => void }) => void>) => {
    const batch = {
      delete(ref: DocRef) {
        store.delete(ref.key);
      },
    };
    for (const op of ops) op(batch);
  },
  FieldValue: {
    increment: (n: number) => ({ __increment: n }),
  },
}));

vi.mock("firebase-functions", () => ({
  logger: {
    warn: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

import { COLLECTIONS } from "@eee/schemas";
import { logger } from "firebase-functions";

import {
  deterministicDirectNotificationId,
  emitAutoTransitionNotifications,
  purgeExpiredNotifications,
} from "./notifications";

describe("functions notifications — emitAutoTransitionNotifications", () => {
  beforeEach(() => {
    store.clear();
    failForDocIds.clear();
    vi.clearAllMocks();
  });

  it("returns 0 immediately for empty target lists", async () => {
    const count = await emitAutoTransitionNotifications([], "2026-06-01T00:00:00.000Z");
    expect(count).toBe(0);
    expect(store.size).toBe(0);
  });

  it("creates notification + state with registeredEventIds once and is idempotent on double-run", async () => {
    const now = "2026-06-01T00:00:00.000Z";
    const targets = [{ uid: "u-grad-1", personId: "p-grad-1", graduationYear: 2026 }];

    const first = await emitAutoTransitionNotifications(targets, now);
    expect(first).toBe(1);

    const expectedId = deterministicDirectNotificationId(
      "u-grad-1",
      "graduation:auto:p-grad-1:2026",
    );
    const notif = store.get(`${COLLECTIONS.userNotifications}/${expectedId}`);
    expect(notif).toMatchObject({
      recipientUid: "u-grad-1",
      type: "graduation.auto_transitioned",
      category: "graduation",
      read: false,
    });
    const state = store.get(`${COLLECTIONS.notificationState}/u-grad-1`);
    expect(state).toMatchObject({
      directUnreadCount: 1,
      registeredEventIds: [],
    });

    // Second run for the same target must be a complete no-op
    const second = await emitAutoTransitionNotifications(targets, "2026-06-02T00:00:00.000Z");
    expect(second).toBe(0);
    expect(store.get(`${COLLECTIONS.notificationState}/u-grad-1`)?.directUnreadCount).toBe(1);
  });

  it("increments directUnreadCount on existing notificationState without clobbering registeredEventIds", async () => {
    store.set(`${COLLECTIONS.notificationState}/u-grad-2`, {
      tenantId: "eee",
      directUnreadCount: 3,
      broadcastReadBefore: "2026-01-01T00:00:00.000Z",
      readBroadcastIds: ["b1"],
      registeredEventIds: ["ev-1", "ev-2"],
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const count = await emitAutoTransitionNotifications(
      [{ uid: "u-grad-2", personId: "p-grad-2", graduationYear: null }],
      "2026-07-01T00:00:00.000Z",
    );
    expect(count).toBe(1);
    const state = store.get(`${COLLECTIONS.notificationState}/u-grad-2`);
    expect(state).toMatchObject({
      directUnreadCount: 4,
      registeredEventIds: ["ev-1", "ev-2"],
      readBroadcastIds: ["b1"],
    });
  });

  it("isolates per-target transaction failures and still delivers to remaining targets", async () => {
    const now = "2026-06-01T00:00:00.000Z";
    const failingId = deterministicDirectNotificationId("u-fail", "graduation:auto:p-fail:2026");
    failForDocIds.add(failingId);

    const count = await emitAutoTransitionNotifications(
      [
        { uid: "u-fail", personId: "p-fail", graduationYear: 2026 },
        { uid: "u-ok", personId: "p-ok", graduationYear: 2026 },
      ],
      now,
    );
    expect(count).toBe(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    const okId = deterministicDirectNotificationId("u-ok", "graduation:auto:p-ok:2026");
    expect(store.has(`${COLLECTIONS.userNotifications}/${okId}`)).toBe(true);
  });

  it("purgeExpiredNotifications deletes docs strictly before cutoff and preserves docs at/after cutoff", async () => {
    const cutoff = "2026-09-01T00:00:00.000Z";
    store.set(`${COLLECTIONS.userNotifications}/d-expired`, {
      expiresAt: "2026-08-31T23:59:59.999Z",
    });
    store.set(`${COLLECTIONS.userNotifications}/d-exact`, {
      expiresAt: cutoff,
    });
    store.set(`${COLLECTIONS.userNotifications}/d-future`, {
      expiresAt: "2026-10-01T00:00:00.000Z",
    });
    store.set(`${COLLECTIONS.broadcastNotifications}/b-expired`, {
      expiresAt: "2026-08-01T00:00:00.000Z",
    });
    store.set(`${COLLECTIONS.broadcastNotifications}/b-exact`, {
      expiresAt: cutoff,
    });

    const result = await purgeExpiredNotifications(cutoff);
    expect(result).toEqual({ removedDirect: 1, removedBroadcast: 1 });
    expect(store.has(`${COLLECTIONS.userNotifications}/d-expired`)).toBe(false);
    expect(store.has(`${COLLECTIONS.userNotifications}/d-exact`)).toBe(true);
    expect(store.has(`${COLLECTIONS.userNotifications}/d-future`)).toBe(true);
    expect(store.has(`${COLLECTIONS.broadcastNotifications}/b-expired`)).toBe(false);
    expect(store.has(`${COLLECTIONS.broadcastNotifications}/b-exact`)).toBe(true);
  });
});
