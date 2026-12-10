// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockUnstableCache = vi.fn(
  <T extends (...args: never[]) => unknown>(
    fn: T,
    _keys: string[],
    _opts: { tags?: string[]; revalidate?: number },
  ) => fn,
);

vi.mock("next/cache", () => ({
  unstable_cache: mockUnstableCache,
}));

vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  };
});

describe("cache helpers", () => {
  it("quantizes timeBucketIso down to the bucket boundary", async () => {
    const { timeBucketIso } = await import("./cache");
    const fiveMin = 5 * 60 * 1000;
    const t1 = Date.parse("2026-12-10T03:12:01.000Z");
    const t2 = Date.parse("2026-12-10T03:14:59.999Z");
    const t3 = Date.parse("2026-12-10T03:15:00.000Z");

    expect(timeBucketIso(fiveMin, t1)).toBe("2026-12-10T03:10:00.000Z");
    expect(timeBucketIso(fiveMin, t2)).toBe("2026-12-10T03:10:00.000Z");
    expect(timeBucketIso(fiveMin, t3)).toBe("2026-12-10T03:15:00.000Z");
  });

  it("registers unstable_cache with keyParts, tags, and TTL while bypassing it in memory mode", async () => {
    const { CACHE_TAGS, CACHE_TTL, cachedRead } = await import("./cache");
    let calls = 0;
    const wrapped = cachedRead(
      ["test-items"],
      async (limit: number) => {
        calls += 1;
        return { calls, limit };
      },
      { tags: [CACHE_TAGS.people], revalidate: CACHE_TTL.catalog },
    );

    expect(mockUnstableCache).toHaveBeenCalledWith(expect.any(Function), ["test-items"], {
      tags: ["people"],
      revalidate: CACHE_TTL.catalog,
    });

    // In Vitest (DATA_SOURCE=memory), bypasses unstable_cache so each call sees fresh memory state.
    const first = await wrapped(10);
    const second = await wrapped(10);
    expect(first).toEqual({ calls: 1, limit: 10 });
    expect(second).toEqual({ calls: 2, limit: 10 });
  });

  it("produces narrow per-entity and per-type cache tags", async () => {
    const { CACHE_TAGS, entityTag, personTypeTag } = await import("./cache");
    expect(entityTag.person("dr-md-zahid-hasan")).toBe("person:dr-md-zahid-hasan");
    expect(entityTag.paper("abc123")).toBe("paper:abc123");
    expect(entityTag.papersByAuthor("p-1")).toBe("papers:author:p-1");
    expect(personTypeTag("student")).toBe(CACHE_TAGS.peopleStudents);
    expect(personTypeTag("alumni")).toBe(CACHE_TAGS.peopleAlumni);
    expect(personTypeTag("teacher")).toBe(CACHE_TAGS.peopleTeachers);
    expect(personTypeTag("staff")).toBe(CACHE_TAGS.peopleStaff);
  });
});
