import { MEDIA_INTAKE_MAX_BYTES, MEDIA_MAX_BYTES, type RegistrationProof } from "@eee/schemas";

/** Stored ceiling for every registration proof (and hard limit for PDFs). */
export const PROOF_MAX_BYTES = MEDIA_MAX_BYTES;

/** Largest original image accepted before server-side compression to <= PROOF_MAX_BYTES. */
export const PROOF_INTAKE_MAX_BYTES = MEDIA_INTAKE_MAX_BYTES;

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export type ProofType = RegistrationProof["contentType"];

export const PROOF_EXTENSION: Record<ProofType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Identify image type by magic bytes only; browser-supplied Content-Type is never trusted. */
export function sniffImageType(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v)
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/** Decide the real type from the first bytes; the browser-supplied type is never trusted. */
export function sniffProofType(bytes: Uint8Array): ProofType | null {
  const image = sniffImageType(bytes);
  if (image) return image;
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-") {
    return "application/pdf";
  }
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
  { ok: true; type: ProofType } | { ok: false; reason: "empty" | "too-large" | "type" };

export function checkProof(bytes: Uint8Array): ProofCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  const type = sniffProofType(bytes);
  if (!type) return { ok: false, reason: "type" };
  const limit = type === "application/pdf" ? PROOF_MAX_BYTES : PROOF_INTAKE_MAX_BYTES;
  if (bytes.length > limit) return { ok: false, reason: "too-large" };
  return { ok: true, type };
}
