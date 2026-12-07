import { describe, expect, it } from "vitest";

import {
  checkProof,
  PROOF_INTAKE_MAX_BYTES,
  PROOF_MAX_BYTES,
  safeProofName,
  sniffProofType,
} from "./proof";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const pdf = new TextEncoder().encode("%PDF-1.7\n...");
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");

describe("proof upload checks", () => {
  it("recognises allowed files by their bytes", () => {
    expect(sniffProofType(png)).toBe("image/png");
    expect(sniffProofType(jpg)).toBe("image/jpeg");
    expect(sniffProofType(pdf)).toBe("application/pdf");
    expect(sniffProofType(webp)).toBe("image/webp");
  });

  it("rejects scripts, html and empty files whatever they are called", () => {
    expect(checkProof(new TextEncoder().encode("<script>alert(1)</script>"))).toEqual({
      ok: false,
      reason: "type",
    });
    expect(checkProof(new Uint8Array())).toEqual({ ok: false, reason: "empty" });
  });

  it("caps PDFs strictly at 2 MB while allowing larger images for server compression", () => {
    const bigPdf = new Uint8Array(PROOF_MAX_BYTES + 1);
    bigPdf.set(pdf);
    expect(checkProof(bigPdf)).toEqual({ ok: false, reason: "too-large" });

    const largeImage = new Uint8Array(PROOF_MAX_BYTES + 1024);
    largeImage.set(png);
    expect(checkProof(largeImage)).toEqual({ ok: true, type: "image/png" });

    const hugeImage = new Uint8Array(PROOF_INTAKE_MAX_BYTES + 1);
    hugeImage.set(png);
    expect(checkProof(hugeImage)).toEqual({ ok: false, reason: "too-large" });
  });

  it("builds a safe display name with the real extension", () => {
    expect(safeProofName("..\\..\\my id<card>.exe", "image/png")).toBe("my idcard.png");
    expect(safeProofName("", "application/pdf")).toBe("proof.pdf");
  });
});
