import { describe, expect, it } from "vitest";

import { parseServerArgs } from "./server-args";

describe("parseServerArgs", () => {
  it("binds 0.0.0.0 by default even when process.env.HOSTNAME is set (Windows/Docker safety)", () => {
    expect(parseServerArgs([], { HOSTNAME: "Adri-Shikhar" })).toEqual({
      port: 3000,
      hostname: "0.0.0.0",
      dev: true,
    });
    expect(parseServerArgs(["-p", "3100"], { HOSTNAME: "7f3c8a12b4e9" })).toEqual({
      port: 3100,
      hostname: "0.0.0.0",
      dev: true,
    });
  });

  it("supports explicit BIND_HOST, -H, --port, --prod, and rejects invalid ports", () => {
    expect(parseServerArgs(["--prod"], { PORT: "8080", BIND_HOST: "127.0.0.1" })).toEqual({
      port: 8080,
      hostname: "127.0.0.1",
      dev: false,
    });
    expect(
      parseServerArgs(["--port", "4200", "-H", "127.0.0.1"], { NODE_ENV: "production" }),
    ).toEqual({
      port: 4200,
      hostname: "127.0.0.1",
      dev: false,
    });
    // Invalid ports fall back safely
    expect(parseServerArgs(["-p", "0"], { PORT: "not-a-number" }).port).toBe(3000);
    expect(parseServerArgs(["-p", "70000"], {}).port).toBe(3000);
  });
});
