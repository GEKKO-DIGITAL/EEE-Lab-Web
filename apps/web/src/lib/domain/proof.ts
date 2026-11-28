import type { RegistrationProof } from "@eee/schemas";

export const PROOF_MAX_BYTES = 4 * 1024 * 1024;

export type ProofType = RegistrationProof["contentType"];

export const PROOF_EXTENSION: Record<ProofType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Decide the real type from the first bytes; the browser-supplied type is never trusted. */
export function sniffProofType(bytes: Uint8Array): ProofType | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)
  )
    return "image/png";
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  if (b.length >= 5 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-") return "application/pdf";
  return null;
}

/** A display-safe file name: no paths, no control characters, bounded length. */
export function safeProofName(raw: string, type: ProofType): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    // eslint-disable-next-line no-control-regex -- strip control characters from user-supplied names
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const dot = cleaned.lastIndexOf(".");
  const stem = (dot > 0 ? cleaned.slice(0, dot) : cleaned).slice(0, 80).trim();
  return `${stem || "proof"}.${PROOF_EXTENSION[type]}`;
}

export type ProofCheck =
  | { ok: true; type: ProofType }
  | { ok: false; reason: "empty" | "too-large" | "type" };

export function checkProof(bytes: Uint8Array): ProofCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > PROOF_MAX_BYTES) return { ok: false, reason: "too-large" };
  const type = sniffProofType(bytes);
  return type ? { ok: true, type } : { ok: false, reason: "type" };
}
