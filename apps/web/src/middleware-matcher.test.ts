// @vitest-environment node
import { describe, expect, it } from "vitest";

import { DISABLED_PUBLIC_PREFIXES, ROUTE_POLICIES } from "@eee/rbac";

import { config } from "./middleware";

/** The always-on (cookie-independent) matcher entries, as plain path prefixes. */
const alwaysOn = config.matcher
  .filter((m): m is string => typeof m === "string")
  .map((m) => m.replace(/\/:path\*$/, "").replace(/\/\(.*$/, ""));

function covered(prefix: string) {
  return alwaysOn.some((p) => prefix === p || prefix.startsWith(`${p}/`));
}

describe("middleware matcher", () => {
  it("always runs on every RBAC-protected prefix, signed in or not", () => {
    for (const { prefix } of ROUTE_POLICIES) expect(covered(prefix), prefix).toBe(true);
  });

  it("always runs on switched-off public sections so they answer 404", () => {
    for (const prefix of DISABLED_PUBLIC_PREFIXES) expect(covered(prefix), prefix).toBe(true);
  });

  it("runs on public pages only for signed-in visitors", () => {
    const rest = config.matcher.find((m) => typeof m !== "string");
    expect(rest).toMatchObject({ has: [{ type: "cookie", key: "eee_signed_in" }] });
  });
});
