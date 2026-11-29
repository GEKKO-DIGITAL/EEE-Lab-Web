import "server-only";

import sharp from "sharp";

import { MEDIA_MAX_BYTES } from "@eee/schemas";

import { AppError, blocked } from "@/lib/errors/app-error";

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

const MAX_INPUT_PIXELS = 60_000_000;
const QUALITY_LADDER = [82, 74, 66, 58, 50] as const;
const MIN_EDGE = 960;
const DOWNSCALE_FACTOR = 0.85;
const MAX_CONCURRENT_JOBS = 2;

let activeJobs = 0;
const waitQueue: Array<() => void> = [];

/** Bound concurrent libvips decodes so parallel 48 MP uploads cannot OOM a small VPS. */
async function withProcessingSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeJobs >= MAX_CONCURRENT_JOBS) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activeJobs++;
  try {
    return await fn();
  } finally {
    activeJobs--;
    const next = waitQueue.shift();
    if (next) next();
  }
}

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

export type ProcessedImage = {
  bytes: Uint8Array;
  width: number;
  height: number;
  contentType: "image/webp";
};

/**
 * Decode, orient, strip EXIF/GPS, resize and compress an image into WebP at or
 * under `maxBytes` (default 2 MiB). Never trusts client metadata or upscales.
 */
export async function processImage(
  input: Uint8Array,
  opts: { maxEdge: number; maxBytes?: number },
): Promise<ProcessedImage> {
  if (input.length === 0) {
    throw blocked("That file is empty. Choose a JPG, PNG or WebP image.", "validation");
  }
  const detected = sniffImageType(input);
  if (!detected) {
    throw blocked("Use a JPG, PNG or WebP image.", "validation");
  }

  const maxBytes = opts.maxBytes ?? MEDIA_MAX_BYTES;
  // Keep native libvips memory and thread count flat across requests on small VPS/containers.
  sharp.cache(false);
  sharp.concurrency(2);

  return withProcessingSlot(async () => {
    let base: Buffer;
    let baseWidth: number;
    let baseHeight: number;
    try {
      // Normalise orientation and strip all EXIF/GPS once; pages: 1 prevents animated WebP amplification.
      const { data, info } = await sharp(input, {
        limitInputPixels: MAX_INPUT_PIXELS,
        pages: 1,
        failOn: "error",
      })
        .rotate()
        .resize({
          width: opts.maxEdge,
          height: opts.maxEdge,
          fit: "inside",
          withoutEnlargement: true,
        })
        .toBuffer({ resolveWithObject: true });
      base = data;
      baseWidth = info.width;
      baseHeight = info.height;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/pixel limit/i.test(msg)) {
        throw new AppError("too-large", "Image exceeds pixel limit", {
          userMessage: "That image has too many pixels to process. Try a smaller photo.",
        });
      }
      throw blocked("We couldn't read that image. Use a valid JPG, PNG or WebP file.", "validation");
    }

    let currentEdge = Math.max(baseWidth, baseHeight);
    let lastInfo: { width: number; height: number } = { width: baseWidth, height: baseHeight };

    // Try progressively lower WebP quality first; if still over cap, step down dimensions.
    for (let pass = 0; pass < 8; pass++) {
      const resized =
        pass === 0
          ? base
          : await sharp(base)
              .resize({
                width: currentEdge,
                height: currentEdge,
                fit: "inside",
                withoutEnlargement: true,
              })
              .toBuffer();

      const qualities = pass === 0 ? QUALITY_LADDER : ([50, 42] as const);
      for (const quality of qualities) {
        const { data, info } = await sharp(resized)
          .webp({ quality, effort: 4 })
          .toBuffer({ resolveWithObject: true });
        lastInfo = { width: info.width, height: info.height };
        if (data.length <= maxBytes) {
          return {
            bytes: new Uint8Array(data),
            width: info.width,
            height: info.height,
            contentType: "image/webp",
          };
        }
      }

      if (currentEdge <= MIN_EDGE) break;
      currentEdge = Math.max(MIN_EDGE, Math.floor(currentEdge * DOWNSCALE_FACTOR));
    }

    console.warn("[media] image remained over cap after compression", {
      maxBytes,
      width: lastInfo.width,
      height: lastInfo.height,
    });
    throw new AppError("too-large");
  });
}
