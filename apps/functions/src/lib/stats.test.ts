import { describe, expect, it } from "vitest";

import { transition } from "./stats";

describe("transition", () => {
  it("is zero when the counted state does not change", () => {
    expect(transition(false, false)).toBe(0);
    expect(transition(true, true)).toBe(0);
  });
  it("counts in on publish and out on unpublish/delete", () => {
    expect(transition(false, true)).toBe(1);
    expect(transition(true, false)).toBe(-1);
  });
});
