import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { crc32 } from 'node:zlib';

import {
  alphaBox,
  decodePng,
  downscale,
  encodePng,
  isPng,
  pngSize,
} from '../../remove-background/png.ts';
import { makeImage, noise, rawPng, zlib } from './helpers.ts';

const DEMO_GARMENT = new URL('../../../../assets/demo/tshirt-tryon.png', import.meta.url);

describe('pngSize / isPng', () => {
  test('reads the size of a PNG', () => {
    const png = rawPng(3, 2, { colorType: 6, rows: [Array(12).fill(0), Array(12).fill(0)] });
    assert.equal(isPng(png), true);
    assert.deepEqual(pngSize(png), { width: 3, height: 2 });
  });

  test('rejects other files', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(40).fill(0)]);
    assert.equal(isPng(jpeg), false);
    assert.equal(pngSize(jpeg), null);
  });
});

describe('encodePng / decodePng', () => {
  test('round-trips every pixel, whatever filter each row gets', async () => {
    const random = noise(7);
    const image = makeImage(37, 23, (x, y) =>
      y % 3 === 0 ? [x * 6, y * 9, 200, 255] : [random(), random(), random(), (x * y) % 256]
    );
    const decoded = await decodePng(await encodePng(image, zlib.deflate), zlib.inflate);
    assert.deepEqual(decoded, image);
  });

  test('writes chunks with valid CRCs', async () => {
    const png = await encodePng(makeImage(4, 4, () => [1, 2, 3, 4]), zlib.deflate);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let offset = 8;
    while (offset < png.length) {
      const length = view.getUint32(offset);
      const body = png.subarray(offset + 4, offset + 8 + length);
      assert.equal(view.getUint32(offset + 8 + length), crc32(body));
      offset += length + 12;
    }
    assert.equal(offset, png.length);
  });

  test('undoes each PNG filter (values computed by hand)', async () => {
    const png = rawPng(3, 5, {
      colorType: 0,
      filters: [1, 2, 3, 4, 0],
      rows: [
        [10, 10, 10], // Sub → 10 20 30
        [30, 30, 30], // Up → 40 50 60
        [25, 8, 8], // Average → 45 55 65
        [5, 253, 5], // Paeth → 50 52 70
        [7, 8, 9], // None → 7 8 9
      ],
    });
    const image = await decodePng(png, zlib.inflate);
    const grey = [10, 20, 30, 40, 50, 60, 45, 55, 65, 50, 52, 70, 7, 8, 9];
    assert.deepEqual([...image!.data], grey.flatMap((value) => [value, value, value, 255]));
  });

  test('reads grey, grey + alpha and RGB images as RGBA', async () => {
    const grey = await decodePng(rawPng(2, 1, { colorType: 0, rows: [[10, 20]] }), zlib.inflate);
    assert.deepEqual([...grey!.data], [10, 10, 10, 255, 20, 20, 20, 255]);
    const greyAlpha = await decodePng(rawPng(1, 1, { colorType: 4, rows: [[30, 40]] }), zlib.inflate);
    assert.deepEqual([...greyAlpha!.data], [30, 30, 30, 40]);
    const rgb = await decodePng(rawPng(1, 1, { colorType: 2, rows: [[1, 2, 3]] }), zlib.inflate);
    assert.deepEqual([...rgb!.data], [1, 2, 3, 255]);
  });

  test('decodes a PNG written by another encoder (demo garment)', async () => {
    const bytes = new Uint8Array(readFileSync(DEMO_GARMENT));
    const image = await decodePng(bytes, zlib.inflate);
    assert.ok(image);
    assert.deepEqual({ width: image.width, height: image.height }, pngSize(bytes));
    const again = await decodePng(await encodePng(image, zlib.deflate), zlib.inflate);
    assert.deepEqual(again, image);
  });

  test('returns null for variants it does not read', async () => {
    const rows = [[0, 0]];
    assert.equal(await decodePng(rawPng(1, 1, { colorType: 3, rows: [[0]] }), zlib.inflate), null);
    assert.equal(await decodePng(rawPng(1, 1, { colorType: 0, bitDepth: 16, rows }), zlib.inflate), null);
    assert.equal(await decodePng(rawPng(2, 1, { colorType: 0, interlace: 1, rows }), zlib.inflate), null);
    assert.equal(await decodePng(new Uint8Array([1, 2, 3]), zlib.inflate), null);
  });

  test('returns null on corrupted image data', async () => {
    const png = rawPng(2, 2, { colorType: 0, rows: [[1, 2], [3, 4]] });
    const broken = png.slice();
    broken.fill(0, 41, 49);
    assert.equal(await decodePng(broken, zlib.inflate), null);
  });
});

describe('alphaBox', () => {
  test('frames the opaque pixels', () => {
    const image = makeImage(10, 20, (x, y) => [0, 0, 0, x >= 2 && x < 7 && y >= 5 && y < 15 ? 255 : 0]);
    assert.deepEqual(alphaBox(image), { x: 0.2, y: 0.25, width: 0.5, height: 0.5 });
  });

  test('ignores nearly transparent noise', () => {
    assert.equal(alphaBox(makeImage(4, 4, () => [255, 255, 255, 10])), null);
  });
});

describe('downscale', () => {
  test('keeps a small image untouched', () => {
    const image = makeImage(10, 10, () => [1, 2, 3, 4]);
    assert.equal(downscale(image, 100), image);
  });

  test('shrinks under the pixel budget and keeps the proportions', () => {
    const image = makeImage(400, 300, () => [9, 9, 9, 255]);
    const small = downscale(image, 10_000);
    assert.ok(small.width * small.height <= 10_000);
    assert.ok(Math.abs(small.width / small.height - 4 / 3) < 0.02);
    assert.deepEqual([...small.data.subarray(0, 4)], [9, 9, 9, 255]);
  });

  test('does not darken the edges: transparent pixels do not count in the colour', () => {
    const image = makeImage(2, 2, (x) => (x === 0 ? [200, 100, 50, 255] : [0, 0, 0, 0]));
    assert.deepEqual([...downscale(image, 1).data], [200, 100, 50, 128]);
  });
});
