// Shared test helpers: Node's zlib stands in for the Edge runtime's compression streams.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

import type { RgbaImage, Zlib } from '../../remove-background/png.ts';

export const zlib: Zlib = {
  inflate: async (bytes) => new Uint8Array(inflateSync(bytes)),
  deflate: async (bytes) => new Uint8Array(deflateSync(bytes)),
};

/** Image filled by `pixel(x, y)` → [r, g, b, a]. */
export function makeImage(
  width: number,
  height: number,
  pixel: (x: number, y: number) => number[]
): RgbaImage {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4);
  }
  return { width, height, data };
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array([...Buffer.from(type, 'ascii'), ...data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  out.set(body, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return new Uint8Array(out);
}

/**
 * Independent PNG writer for any colour type, bit depth or interlace flag: `rows` holds the
 * bytes of each scanline, already filtered with `filters[y]` (default 0, no filter).
 */
export function rawPng(
  width: number,
  height: number,
  options: {
    colorType: number;
    bitDepth?: number;
    interlace?: number;
    filters?: number[];
    rows: number[][];
  }
): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([options.bitDepth ?? 8, options.colorType, 0, 0, options.interlace ?? 0], 8);
  const scanlines = new Uint8Array(
    options.rows.flatMap((row, y) => [options.filters?.[y] ?? 0, ...row])
  );
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', header),
    ...chunk('IDAT', deflateSync(scanlines)),
    ...chunk('IEND', new Uint8Array(0)),
  ]);
}

/** Pseudo-random bytes, the same on every run. */
export function noise(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state >> 23;
  };
}
