// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const envState: { DATA_SOURCE: "memory" | "firestore" } = { DATA_SOURCE: "memory" };

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
  get env() {
    return envState;
  },
}));

import { mediaPathOf, putObject, putProof } from "@/lib/storage";
import { GET } from "./route";

function callGet(kind: string, id: string) {
  return GET(new NextRequest(`http://localhost:3000/api/media/${kind}/${id}`), {
    params: Promise.resolve({ kind, id }),
  });
}

describe("GET /api/media/[kind]/[id]", () => {
  beforeEach(() => {
    envState.DATA_SOURCE = "memory";
    globalThis.__eeeObjects = undefined;
  });

  it("returns 404 when DATA_SOURCE is firestore", async () => {
    const id = "abcdefghij1234567890ab";
    await putObject(mediaPathOf("event-cover", id), Uint8Array.from([1, 2, 3]), "image/webp");
    envState.DATA_SOURCE = "firestore";

    const res = await callGet("event-cover", id);
    expect(res.status).toBe(404);
  });

  it("returns 404 for invalid kinds, traversal ids, or missing objects", async () => {
    expect((await callGet("registration-proofs", "abcdefghij1234567890ab")).status).toBe(404);
    expect((await callGet("event-cover", "../secret")).status).toBe(404);
    expect((await callGet("event-cover", "short")).status).toBe(404);
    expect((await callGet("event-cover", "missing1234567890abcde")).status).toBe(404);
  });

  it("streams stored media with hardened headers and never exposes registration proofs", async () => {
    const id = "validmedia1234567890ab";
    const bytes = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
    await putObject(mediaPathOf("news-cover", id), bytes, "image/webp", { committed: "true" });
    await putProof("registration-proofs/u-1/proof.webp", Uint8Array.from([9, 9]), "image/webp");

    const res = await callGet("news-cover", id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
  });
});
