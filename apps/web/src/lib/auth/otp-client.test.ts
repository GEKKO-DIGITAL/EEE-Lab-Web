// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AppError } from "@/lib/errors/app-error";

import { sendResetOtp, verifyResetOtp, type OtpServiceConfig } from "./otp-client";

const CONFIG: OtpServiceConfig = {
  otpUrl: "https://otp-service.example.test/",
  smtpUser: "mrsl-bot@gmail.com",
  smtpPass: "abcdefghijklmnop",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("otp-client", () => {
  it("posts the expected payload to /otp/send", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ success: true, message: "OTP sent" }));

    await sendResetOtp("student@iiuc.ac.bd", { config: CONFIG, fetchImpl: fetchMock });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://otp-service.example.test/otp/send");
    expect(init?.method).toBe("POST");
    const sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(sent).toMatchObject({
      email: "student@iiuc.ac.bd",
      smtp_user: "mrsl-bot@gmail.com",
      smtp_pass: "abcdefghijklmnop",
      app_name: "MRSL Portal",
    });
    expect(sent.subject).toBeTypeOf("string");
    expect(sent.message).toBeTypeOf("string");
    expect(sent.footer).toBeTypeOf("string");
  });

  it("maps 429 on /otp/send to rate-limited and 401/500 to unavailable", async () => {
    await expect(
      sendResetOtp("student@iiuc.ac.bd", {
        config: CONFIG,
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: "limit" }, 429)),
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "rate-limited");

    await expect(
      sendResetOtp("student@iiuc.ac.bd", {
        config: CONFIG,
        fetchImpl: vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: "auth" }, 401)),
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "unavailable");
  });

  it("throws unavailable when SMTP credentials are missing", async () => {
    await expect(
      sendResetOtp("student@iiuc.ac.bd", {
        config: { ...CONFIG, smtpPass: undefined },
        fetchImpl: vi.fn<typeof fetch>(),
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "unavailable");
  });

  it("posts the expected payload to /otp/verify and returns verified: true", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ verified: true }));

    const result = await verifyResetOtp("student@iiuc.ac.bd", "123456", {
      config: CONFIG,
      fetchImpl: fetchMock,
    });
    expect(result).toEqual({ verified: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://otp-service.example.test/otp/verify");
    expect(JSON.parse(String(init?.body))).toEqual({
      email: "student@iiuc.ac.bd",
      smtp_user: "mrsl-bot@gmail.com",
      code: "123456",
    });
  });

  it("maps invalid and expired OTP errors to field-level validation errors", async () => {
    await expect(
      verifyResetOtp("student@iiuc.ac.bd", "000000", {
        config: CONFIG,
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(
            jsonResponse({ verified: false, error: "Invalid OTP", attempts_left: 3 }, 400),
          ),
      }),
    ).rejects.toSatisfy(
      (e: unknown) =>
        AppError.is(e) &&
        e.code === "validation" &&
        e.fieldErrors?.code === "Incorrect code. 3 attempts remaining.",
    );

    await expect(
      verifyResetOtp("student@iiuc.ac.bd", "000000", {
        config: CONFIG,
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(jsonResponse({ verified: false, error: "OTP expired" }, 400)),
      }),
    ).rejects.toSatisfy(
      (e: unknown) =>
        AppError.is(e) && e.code === "validation" && /expired/i.test(e.fieldErrors?.code ?? ""),
    );

    await expect(
      verifyResetOtp("student@iiuc.ac.bd", "000000", {
        config: CONFIG,
        fetchImpl: vi
          .fn<typeof fetch>()
          .mockResolvedValue(jsonResponse({ verified: false, error: "Locked" }, 429)),
      }),
    ).rejects.toSatisfy((e: unknown) => AppError.is(e) && e.code === "rate-limited");
  });
});
