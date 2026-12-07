import { describe, expect, it } from "vitest";

import { advancePager, freshPager, pagerFor, rangeLabel, retreatPager } from "./pager";

describe("pager state", () => {
  it("starts on the first page with a null cursor", () => {
    expect(freshPager("a")).toEqual({ key: "a", index: 0, cursors: [null] });
  });

  it("remembers the cursor of every visited page", () => {
    let s = freshPager("a");
    s = advancePager(s, "c1");
    s = advancePager(s, "c2");
    expect(s.index).toBe(2);
    expect(s.cursors).toEqual([null, "c1", "c2"]);
    s = retreatPager(s);
    expect(s.index).toBe(1);
    expect(s.cursors[s.index]).toBe("c1");
  });

  it("ignores next when there is no further page and back on the first page", () => {
    const s = freshPager("a");
    expect(advancePager(s, null)).toBe(s);
    expect(retreatPager(s)).toBe(s);
  });

  it("drops history when the filters or page size change", () => {
    const moved = advancePager(freshPager("size=10"), "c1");
    expect(pagerFor(moved, "size=10")).toBe(moved);
    expect(pagerFor(moved, "size=20")).toEqual(freshPager("size=20"));
  });

  it("truncates forward history when stepping forward from an earlier page", () => {
    let s = advancePager(advancePager(freshPager("a"), "c1"), "c2");
    s = retreatPager(retreatPager(s));
    s = advancePager(s, "x1");
    expect(s.cursors).toEqual([null, "x1"]);
  });
});

describe("rangeLabel", () => {
  it("describes the rows on screen", () => {
    expect(rangeLabel(0, 10, 10)).toBe("1\u201310");
    expect(rangeLabel(2, 20, 7)).toBe("41\u201347");
    expect(rangeLabel(0, 10, 1)).toBe("1");
    expect(rangeLabel(0, 10, 0)).toBe("");
  });
});
