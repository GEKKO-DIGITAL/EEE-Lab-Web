import { randomBytes } from "node:crypto";

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { MEDIA_MAX_BYTES, PERSON_PHOTO_MAX_BYTES } from "@eee/schemas";

import { AppError } from "@/lib/errors/app-error";

vi.mock("server-only", () => ({}));

import { processImage, sniffImageType } from "./process-image";

describe("processImage", () => {
  it("compresses a ~12 MP high-entropy JPEG down to <= 2 MiB WebP", async () => {
    const width = 4000;
    const height = 3000;
    // High-entropy noise forces a large JPEG (> 5 MB) to stress-test the compression ladder.
    const raw = randomBytes(width * height * 3);
    const largeJpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();

    expect(largeJpeg.length).toBeGreaterThan(MEDIA_MAX_BYTES);

    const out = await processImage(new Uint8Array(largeJpeg), { maxEdge: 1920 });
    expect(out.contentType).toBe("image/webp");
    expect(out.bytes.length).toBeLessThanOrEqual(MEDIA_MAX_BYTES);
    expect(sniffImageType(out.bytes)).toBe("image/webp");
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(1920);
  }, 30_000);

  it("compresses a large portrait down to the 1 MiB person-photo ceiling", async () => {
    const width = 3000;
    const height = 3000;
    const raw = randomBytes(width * height * 3);
    const largeJpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();
    expect(largeJpeg.length).toBeGreaterThan(PERSON_PHOTO_MAX_BYTES);

    const out = await processImage(new Uint8Array(largeJpeg), {
      maxEdge: 1024,
      maxBytes: PERSON_PHOTO_MAX_BYTES,
    });
    expect(out.bytes.length).toBeLessThanOrEqual(PERSON_PHOTO_MAX_BYTES);
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(1024);
  }, 30_000);

  it("applies EXIF orientation and strips EXIF metadata", async () => {
    const oriented = await sharp({
      create: { width: 400, height: 200, channels: 3, background: { r: 26, g: 86, b: 219 } },
    })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 90 })
      .toBuffer();

    const out = await processImage(new Uint8Array(oriented), { maxEdge: 1920 });
    // Orientation 6 rotates 90 deg CW: 400x200 becomes 200x400.
    expect(out.width).toBe(200);
    expect(out.height).toBe(400);

    const meta = await sharp(out.bytes).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("preserves alpha transparency on PNG images and does not upscale small inputs", async () => {
    const transparentPng = await sharp({
      create: {
        width: 240,
        height: 160,
        channels: 4,
        background: { r: 8, g: 145, b: 178, alpha: 0.4 },
      },
    })
      .png()
      .toBuffer();

    const out = await processImage(new Uint8Array(transparentPng), { maxEdge: 1920 });
    expect(out.width).toBe(240);
    expect(out.height).toBe(160);
    const meta = await sharp(out.bytes).metadata();
    expect(meta.hasAlpha).toBe(true);
  });

  it("rejects unsupported formats (GIF, SVG, HEIC, empty, random bytes)", async () => {
    const samples = [
      new Uint8Array(),
      new TextEncoder().encode("GIF89a\x01\x00\x01\x00"),
      new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
      Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]),
      new TextEncoder().encode("not an image at all"),
    ];
    for (const sample of samples) {
      await expect(processImage(sample, { maxEdge: 1920 })).rejects.toSatisfy(
        (e: unknown) => AppError.is(e) && e.code === "validation",
      );
    }
  });

  it("rejects images exceeding the 60 MP pixel-bomb limit", async () => {
    // 10000x7000 = 70 MP solid PNG is tiny in bytes (~60 KB) but blows past limitInputPixels.
    const bomb = await sharp({
      create: { width: 10_000, height: 7000, channels: 3, background: { r: 10, g: 15, b: 30 } },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();

    await expect(processImage(new Uint8Array(bomb), { maxEdge: 1920 })).rejects.toSatisfy(
      (e: unknown) => AppError.is(e) && e.code === "too-large",
    );
  });
});
