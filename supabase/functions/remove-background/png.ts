// PNG helpers for the remove-background Edge Function: read the cutout, measure its
// opaque area, shrink it and write it back. No dependency: runs on Deno and on Node.

export interface RgbaImage {
  width: number;
  height: number;
  /** 8-bit RGBA, row after row. */
  data: Uint8Array;
}

/** Bounding box (0..1) of the opaque pixels, used to suggest the anchors (US19). */
export interface AlphaBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** zlib (RFC 1950) inflate or deflate, provided by the runtime. */
export type ZlibStep = (bytes: Uint8Array) => Promise<Uint8Array>;

export interface Zlib {
  inflate: ZlibStep;
  deflate: ZlibStep;
}

interface PngHeader {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Bytes per pixel of the 8-bit colour types read here: grey, RGB, grey + alpha, RGBA. */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 };
/** Below this alpha a pixel counts as background (soft edges, compression noise). */
const OPAQUE_THRESHOLD = 16;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((value, index) => bytes[index] === value);
}

/** Width and height read from the PNG header (IHDR chunk), or null if it is not a PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (!isPng(bytes) || bytes.length < 24) return null;
  const view = viewOf(bytes);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function readChunks(bytes: Uint8Array): { header: PngHeader; idat: Uint8Array } | null {
  if (!isPng(bytes)) return null;
  const view = viewOf(bytes);
  const idat: Uint8Array[] = [];
  let header: PngHeader | null = null;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const start = offset + 8;
    const end = start + view.getUint32(offset);
    if (end + 4 > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(offset + 4, start));
    if (type === 'IEND') break;
    if (type === 'IDAT') idat.push(bytes.subarray(start, end));
    if (type === 'IHDR') {
      header = {
        width: view.getUint32(start),
        height: view.getUint32(start + 4),
        bitDepth: bytes[start + 8],
        colorType: bytes[start + 9],
        interlace: bytes[start + 12],
      };
    }
    offset = end + 4;
  }
  return header && idat.length > 0 ? { header, idat: concat(idat) } : null;
}

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const toLeft = Math.abs(p - left);
  const toUp = Math.abs(p - up);
  const toUpLeft = Math.abs(p - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
}

/**
 * Prediction of every byte of a row for PNG filter `type` (0 None, 1 Sub, 2 Up, 3 Average,
 * 4 Paeth), read from `pixels` where the row starts at `row` (the row above at `row - stride`
 * when `hasUp`). One loop per filter: this runs on millions of bytes.
 */
function predictRow(
  type: number,
  pixels: Uint8Array,
  row: number,
  stride: number,
  bpp: number,
  hasUp: boolean,
  out: Uint8Array
): void {
  const up = row - stride;
  if (type === 0) {
    out.fill(0);
  } else if (type === 2 && hasUp) {
    out.set(pixels.subarray(up, up + stride));
  } else if (type === 1 || !hasUp) {
    // Without a row above, Up predicts 0, Average half the left byte and Paeth the left byte.
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? pixels[row + i - bpp] : 0;
      out[i] = type === 2 ? 0 : type === 3 ? left >> 1 : left;
    }
  } else {
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? pixels[row + i - bpp] : 0;
      const above = pixels[up + i];
      out[i] =
        type === 3 ? (left + above) >> 1 : paeth(left, above, i >= bpp ? pixels[up + i - bpp] : 0);
    }
  }
}

/** Undoes the per-row filters; null on an unknown filter or truncated data. */
function unfilter(raw: Uint8Array, width: number, height: number, bpp: number): Uint8Array | null {
  const stride = width * bpp;
  if (raw.length < (stride + 1) * height) return null;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const row = y * stride;
    if (type > 4) return null;
    if (type === 0 || (type === 2 && y === 0)) {
      out.set(raw.subarray(src, src + stride), row);
    } else if (type === 1 || type === 2) {
      // Sub and Up only need bytes already written: decode in place, no prediction buffer.
      const from = type === 1 ? bpp : stride;
      for (let i = 0; i < stride; i++) {
        const base = type === 1 && i < bpp ? 0 : out[row + i - from];
        out[row + i] = (raw[src + i] + base) & 0xff;
      }
    } else {
      // Average and Paeth read the left byte as decoded: go byte by byte.
      for (let i = 0; i < stride; i++) {
        const left = i >= bpp ? out[row + i - bpp] : 0;
        const up = y > 0 ? out[row - stride + i] : 0;
        const upLeft = y > 0 && i >= bpp ? out[row - stride + i - bpp] : 0;
        const prediction = type === 3 ? (left + up) >> 1 : paeth(left, up, upLeft);
        out[row + i] = (raw[src + i] + prediction) & 0xff;
      }
    }
  }
  return out;
}

function toRgba(pixels: Uint8Array, count: number, colorType: number): Uint8Array {
  if (colorType === 6) return pixels;
  const out = new Uint8Array(count * 4);
  const bpp = CHANNELS[colorType];
  for (let p = 0; p < count; p++) {
    const s = p * bpp;
    const grey = colorType === 0 || colorType === 4;
    out[p * 4] = pixels[s];
    out[p * 4 + 1] = grey ? pixels[s] : pixels[s + 1];
    out[p * 4 + 2] = grey ? pixels[s] : pixels[s + 2];
    out[p * 4 + 3] = colorType === 4 ? pixels[s + 1] : 255;
  }
  return out;
}

/**
 * Decodes an 8-bit, non-interlaced grey / RGB / RGBA PNG. Returns null for the other
 * variants (palette, 16-bit, interlaced) or damaged data: the caller keeps the file as is.
 */
export async function decodePng(bytes: Uint8Array, inflate: ZlibStep): Promise<RgbaImage | null> {
  const chunks = readChunks(bytes);
  if (!chunks) return null;
  const { width, height, bitDepth, colorType, interlace } = chunks.header;
  const bpp = CHANNELS[colorType];
  if (bitDepth !== 8 || interlace !== 0 || !bpp || width === 0 || height === 0) return null;
  const raw = await inflate(chunks.idat).catch(() => null);
  const pixels = raw && unfilter(raw, width, height, bpp);
  if (!pixels) return null;
  return { width, height, data: toRgba(pixels, width * height, colorType) };
}

/** Box of the pixels whose alpha reaches the threshold, normalized to 0..1; null if none. */
export function alphaBox(image: RgbaImage): AlphaBox | null {
  const { width, height, data } = image;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < OPAQUE_THRESHOLD) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return {
    x: minX / width,
    y: minY / height,
    width: (maxX - minX + 1) / width,
    height: (maxY - minY + 1) / height,
  };
}

/** Averages a block of source pixels, weighting colours by alpha (no dark fringe). */
function averageBlock(image: RgbaImage, x0: number, x1: number, y0: number, y1: number) {
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * image.width + x) * 4;
      const alpha = image.data[i + 3];
      r += image.data[i] * alpha;
      g += image.data[i + 1] * alpha;
      b += image.data[i + 2] * alpha;
      a += alpha;
    }
  }
  const count = (x1 - x0) * (y1 - y0);
  return a === 0 ? [0, 0, 0, 0] : [r / a, g / a, b / a, a / count].map(Math.round);
}

/** Shrinks the image to at most `maxPixels`, keeping its proportions (area average). */
export function downscale(image: RgbaImage, maxPixels: number): RgbaImage {
  const { width, height } = image;
  if (width * height <= maxPixels) return image;
  const scale = Math.sqrt(maxPixels / (width * height));
  const outWidth = Math.max(1, Math.floor(width * scale));
  const outHeight = Math.max(1, Math.floor(height * scale));
  const data = new Uint8Array(outWidth * outHeight * 4);
  for (let oy = 0; oy < outHeight; oy++) {
    const y0 = Math.floor((oy * height) / outHeight);
    const y1 = Math.max(y0 + 1, Math.floor(((oy + 1) * height) / outHeight));
    for (let ox = 0; ox < outWidth; ox++) {
      const x0 = Math.floor((ox * width) / outWidth);
      const x1 = Math.max(x0 + 1, Math.floor(((ox + 1) * width) / outWidth));
      data.set(averageBlock(image, x0, x1, y0, y1), (oy * outWidth + ox) * 4);
    }
  }
  return { width: outWidth, height: outHeight, data };
}

/** Filters tried on each row: Sub, Up and Paeth almost always win on photos. */
const ENCODE_FILTERS = [1, 2, 4];

/** Filters every row with the filter that gives the smallest residuals (usual heuristic). */
function filterRows(image: RgbaImage): Uint8Array {
  const stride = image.width * 4;
  const out = new Uint8Array((stride + 1) * image.height);
  const prediction = new Uint8Array(stride);
  const candidate = new Uint8Array(stride);
  for (let y = 0; y < image.height; y++) {
    const row = y * stride;
    let bestScore = Infinity;
    for (const type of ENCODE_FILTERS) {
      predictRow(type, image.data, row, stride, 4, y > 0, prediction);
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const value = (image.data[row + i] - prediction[i]) & 0xff;
        candidate[i] = value;
        score += value < 128 ? value : 256 - value;
      }
      if (score >= bestScore) continue;
      bestScore = score;
      out[y * (stride + 1)] = type;
      out.set(candidate, y * (stride + 1) + 1);
    }
  }
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = viewOf(out);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(data.length + 8, crc32(out.subarray(4, data.length + 8)));
  return out;
}

/** Writes an 8-bit RGBA PNG. */
export async function encodePng(image: RgbaImage, deflate: ZlibStep): Promise<Uint8Array> {
  const header = new Uint8Array(13);
  viewOf(header).setUint32(0, image.width);
  viewOf(header).setUint32(4, image.height);
  header.set([8, 6, 0, 0, 0], 8);
  return concat([
    new Uint8Array(SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', await deflate(filterRows(image))),
    chunk('IEND', new Uint8Array(0)),
  ]);
}
