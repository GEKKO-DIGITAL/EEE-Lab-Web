// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AppError } from "@/lib/errors/app-error";
import { assertSameOrigin, readBoundedFormData } from "./upload-guard";

describe("upload-guard: assertSameOrigin", () => {
  it("rejects requests with missing Origin, Referer, and Sec-Fetch-Site", () => {
    const req = new NextRequest("http://localhost:3000/api/uploads/image", { method: "POST" });
    expect(() => assertSameOrigin(req)).toThrow(AppError);
  });

  it("rejects Origin: null, mismatched Origin, mismatched Referer, and cross-site/same-site fetches", () => {
    const cases: Array<Record<string, string>> = [
      { origin: "null" },
      { origin: "https://evil.example" },
      { referer: "https://evil.example/form" },
      { referer: "not-a-valid-url" },
      { "sec-fetch-site": "cross-site", origin: "http://localhost:3000" },
      { "sec-fetch-site": "same-site" },
    ];
    for (const headers of cases) {
      const req = new NextRequest("http://localhost:3000/api/uploads/image", {
        method: "POST",
        headers,
      });
      expect(() => assertSameOrigin(req)).toThrow(AppError);
    }
  });

  it("allows matching Origin, reverse-proxy forwarded Origin, matching Referer, or Sec-Fetch-Site: same-origin", () => {
    expect(() =>
      assertSameOrigin(
        new NextRequest("http://localhost:3000/api/uploads/image", {
          method: "POST",
          headers: { origin: "http://localhost:3000" },
        }),
      ),
    ).not.toThrow();

    expect(() =>
      assertSameOrigin(
        new NextRequest("http://127.0.0.1:8080/api/uploads/image", {
          method: "POST",
          headers: {
            origin: "https://eee.iiuc.ac.bd",
            "x-forwarded-host": "eee.iiuc.ac.bd",
            "x-forwarded-proto": "https",
          },
        }),
      ),
    ).not.toThrow();

    expect(() =>
      assertSameOrigin(
        new NextRequest("http://localhost:3000/api/uploads/image", {
          method: "POST",
          headers: { referer: "http://localhost:3000/portal/admin/events/new" },
        }),
      ),
    ).not.toThrow();

    expect(() =>
      assertSameOrigin(
        new NextRequest("http://localhost:3000/api/uploads/image", {
          method: "POST",
          headers: { "sec-fetch-site": "same-origin" },
        }),
      ),
    ).not.toThrow();
  });
});

describe("upload-guard: readBoundedFormData", () => {
  it("rejects non-multipart Content-Type and oversized Content-Length", async () => {
    const jsonReq = new NextRequest("http://localhost:3000/api/uploads/image", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    await expect(readBoundedFormData(jsonReq, 1024)).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "validation",
    );

    const bigReq = new NextRequest("http://localhost:3000/api/uploads/image", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x", "content-length": "5000" },
    });
    await expect(readBoundedFormData(bigReq, 1024)).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "too-large",
    );
  });

  it("aborts chunked streams that exceed maxBodyBytes and parses valid multipart bodies", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(600));
        controller.enqueue(new Uint8Array(600));
        controller.close();
      },
    });
    const bigStreamReq = new NextRequest("http://localhost:3000/api/uploads/image", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body: stream,
      duplex: "half",
    });
    await expect(readBoundedFormData(bigStreamReq, 1024)).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "too-large",
    );

    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
    const okReq = new NextRequest("http://localhost:3000/api/uploads/image", {
      method: "POST",
      body: form,
    });
    const parsed = await readBoundedFormData(okReq, 10 * 1024);
    expect(parsed.get("file")).toBeInstanceOf(File);
  });
});
