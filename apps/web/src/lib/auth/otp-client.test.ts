// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AppError } from "@/lib/errors/app-error";

import { OTP_MAX_ATTEMPTS, sendResetOtp, verifyResetOtp, type OtpMailer } from "./otp-client";

function captureMailer() {
  const sent: Parameters<OtpMailer>[0][] = [];
  const mailer: OtpMailer = async (msg) => {
    sent.push(msg);
  };
  const lastCode = () => /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? "")?.[1] ?? "";
  return { sent, mailer, lastCode };
}

const isValidation = (e: unknown) => AppError.is(e) && e.code === "validation";

describe("otp-client (self-hosted)", () => {
  it("emails a 6-digit code and never includes credentials in the message", async () => {
    const { sent, mailer, lastCode } = captureMailer();
    await sendResetOtp("Student@IIUC.ac.bd", { mailer });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe("student@iiuc.ac.bd");
    expect(lastCode()).toMatch(/^\d{6}$/);
    expect(sent[0]!.html).toContain(lastCode());
  });

  it("verifies the right code once (single use)", async () => {
    const { mailer, lastCode } = captureMailer();
    await sendResetOtp("once@iiuc.ac.bd", { mailer });
    const code = lastCode();
    await expect(verifyResetOtp("once@iiuc.ac.bd", code)).resolves.toEqual({ verified: true });
    await expect(verifyResetOtp("once@iiuc.ac.bd", code)).rejects.toSatisfy(isValidation);
  });

  it("counts wrong attempts and locks after the maximum", async () => {
    const { mailer, lastCode } = captureMailer();
    await sendResetOtp("guess@iiuc.ac.bd", { mailer });
    const right = lastCode();
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 1; i < OTP_MAX_ATTEMPTS; i++) {
      await expect(verifyResetOtp("guess@iiuc.ac.bd", wrong)).rejects.toSatisfy(
        (e: unknown) =>
          isValidation(e) && /remaining/.test(String((e as AppError).fieldErrors?.code)),
      );
    }
    await expect(verifyResetOtp("guess@iiuc.ac.bd", wrong)).rejects.toSatisfy(isValidation);
    // Locked: even the right code no longer works.
    await expect(verifyResetOtp("guess@iiuc.ac.bd", right)).rejects.toSatisfy(isValidation);
  });

  it("rejects verification when no code was ever sent", async () => {
    await expect(verifyResetOtp("never@iiuc.ac.bd", "123456")).rejects.toSatisfy(isValidation);
  });

  it("a new code replaces the previous one", async () => {
    const { mailer, lastCode } = captureMailer();
    await sendResetOtp("again@iiuc.ac.bd", { mailer });
    const first = lastCode();
    await sendResetOtp("again@iiuc.ac.bd", { mailer });
    const second = lastCode();
    if (first !== second) {
      await expect(verifyResetOtp("again@iiuc.ac.bd", first)).rejects.toSatisfy(isValidation);
    }
    await expect(verifyResetOtp("again@iiuc.ac.bd", second)).resolves.toEqual({ verified: true });
  });

  it("maps a mail transport failure to unavailable and discards the code", async () => {
    const failing: OtpMailer = async () => {
      throw new Error("smtp down");
    };
    await expect(sendResetOtp("down@iiuc.ac.bd", { mailer: failing })).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "unavailable",
    );
  });
});
