import { customAlphabet } from "nanoid";

/** URL-safe, unambiguous, 10 chars: ~57 bits. */
const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
const nano = customAlphabet(alphabet, 10);

export function newId(): string {
  return nano();
}

export function newToken(size = 32): string {
  return customAlphabet("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ", size)();
}

export function slugify(input: string, maxLen = 72): string {
  const s = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
  return s || "item";
}

/** Append a short suffix so slugs stay unique without a lookup round-trip. */
export function slugWithSuffix(input: string): string {
  return `${slugify(input, 60)}-${customAlphabet(alphabet, 4)()}`;
}
