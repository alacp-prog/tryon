// Turns the PNG sent back by the background-removal service into the try-on image
// the app accepts: small enough to upload and display, with its opaque area measured.
import {
  alphaBox,
  decodePng,
  downscale,
  encodePng,
  pngSize,
  type AlphaBox,
  type Zlib,
} from './png.ts';

/** About the old Remove.bg « medium » size: sharp on a phone, light to download. */
export const TARGET_PIXELS = 1_500_000;
/** Same limit as the app (TRYON_IMAGE_RULES.maxBytes in src/types/product.ts). */
export const MAX_CUTOUT_BYTES = 5 * 1024 * 1024;
/** Each retry keeps this share of the pixels when the PNG is still too heavy. */
const SHRINK_STEP = 0.6;
const MAX_SHRINKS = 3;

export interface PreparedCutout {
  bytes: Uint8Array;
  width: number;
  height: number;
  alphaBox: AlphaBox | null;
}

/**
 * Shrinks the cutout to about TARGET_PIXELS (same proportions, so the US20 editor can
 * still lay it over the source photo) and measures its opaque area.
 * Returns null when it cannot be brought under MAX_CUTOUT_BYTES.
 */
export async function prepareCutout(png: Uint8Array, zlib: Zlib): Promise<PreparedCutout | null> {
  const image = await decodePng(png, zlib.inflate);
  if (!image) {
    // Variant we cannot read (palette, 16-bit…): usable as is if it is light enough.
    const size = pngSize(png);
    return size && png.length <= MAX_CUTOUT_BYTES ? { bytes: png, ...size, alphaBox: null } : null;
  }

  let target = TARGET_PIXELS;
  let scaled = downscale(image, target);
  let bytes =
    scaled === image && png.length <= MAX_CUTOUT_BYTES ? png : await encodePng(scaled, zlib.deflate);
  for (let shrink = 0; bytes.length > MAX_CUTOUT_BYTES && shrink < MAX_SHRINKS; shrink++) {
    target = Math.min(target, scaled.width * scaled.height) * SHRINK_STEP;
    scaled = downscale(image, target);
    bytes = await encodePng(scaled, zlib.deflate);
  }
  if (bytes.length > MAX_CUTOUT_BYTES) return null;
  return { bytes, width: scaled.width, height: scaled.height, alphaBox: alphaBox(scaled) };
}
