import { describe, expect, it } from "vitest";

import { resolveApprovalSupervisorId } from "./supervisor-requests.domain";

describe("resolveApprovalSupervisorId", () => {
  it("prefers an explicitly picked supervisor over the preferred one", () => {
    expect(resolveApprovalSupervisorId("pref-1", "picked-1")).toBe("picked-1");
  });

  it("falls back to the preferred supervisor when none is picked", () => {
    expect(resolveApprovalSupervisorId("pref-1", null)).toBe("pref-1");
    expect(resolveApprovalSupervisorId("pref-1", undefined)).toBe("pref-1");
  });

  it("requires a supervisor when neither preferred nor picked", () => {
    expect(() => resolveApprovalSupervisorId(null, null)).toThrow("supervisor-required");
  });
});
