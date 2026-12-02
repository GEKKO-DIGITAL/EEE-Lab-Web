// @vitest-environment node
import { describe, expect, it } from "vitest";

import { cursorFor, decodeCursor, encodeCursor, pageSpec, toPage } from "./cursor";
import { MemoryDb } from "./memory";
import { arrayUnion, inc } from "./types";

type Row = { id: string; name: string; score: number; tags: string[]; nested?: { k: number } };

async function seeded() {
  const db = new MemoryDb();
  const col = db.collection<Row>("rows");
  const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({
    id: `r${String(i).padStart(2, "0")}`,
    name: `Name ${String.fromCharCode(65 + (i % 26))}`,
    score: i % 5,
    tags: i % 2 === 0 ? ["even", `t${i}`] : ["odd", `t${i}`],
    nested: { k: 25 - i },
  }));
  const b = db.batch();
  for (const r of rows) b.set(col, r.id, r);
  await b.commit();
  return { db, col, rows };
}

describe("cursor", () => {
  it("round-trips values and rejects malformed input", () => {
    const c = encodeCursor(["a", 2, "id"]);
    expect(decodeCursor(c, 3)).toEqual(["a", 2, "id"]);
    expect(decodeCursor(c, 2)).toBeUndefined();
    expect(decodeCursor("not-base64!!", 3)).toBeUndefined();
    expect(decodeCursor(null, 3)).toBeUndefined();
  });

  it("reads nested paths for cursor values", () => {
    const c = cursorFor({ id: "x", nested: { k: 4 } }, [["nested.k", "asc"]]);
    expect(decodeCursor(c, 2)).toEqual([4, "x"]);
  });
});

describe("MemoryDb query semantics (mirror Firestore)", () => {
  it("paginates with limit+1 and opaque cursors without overlap", async () => {
    const { col } = await seeded();
    const order = [
      ["score", "asc"],
      ["id", "asc"],
    ] as const;
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 10; page++) {
      const rows = await col.query(pageSpec({ orderBy: [...order] }, 7, cursor));
      const p = toPage(rows, 7, [...order]);
      seen.push(...p.items.map((r) => r.id));
      cursor = p.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25);
  });

  it("supports where ops: ==, in, array-contains, range", async () => {
    const { col } = await seeded();
    expect(await col.query({ where: [["score", "==", 3]] })).toHaveLength(5);
    expect(await col.query({ where: [["score", "in", [0, 1]]] })).toHaveLength(10);
    expect(await col.query({ where: [["tags", "array-contains", "even"]] })).toHaveLength(13);
    expect(await col.query({ where: [["score", ">=", 3]] })).toHaveLength(10);
    expect(await col.count({ where: [["score", "<", 1]] })).toBe(5);
  });

  it("applies field ops in update()", async () => {
    const { col } = await seeded();
    await col.update("r00", { score: inc(10), tags: arrayUnion("new", "even") });
    const row = await col.get("r00");
    expect(row?.score).toBe(10);
    expect(row?.tags).toEqual(["even", "t0", "new"]);
  });

  it("runs transactions atomically", async () => {
    const { db, col } = await seeded();
    await db.transaction(async (tx) => {
      const r = await tx.get(col, "r01");
      tx.update(col, "r01", { score: (r?.score ?? 0) + 100 });
    });
    expect((await col.get("r01"))?.score).toBe(101);
  });
});
