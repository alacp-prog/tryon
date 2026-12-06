import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { MAX_CUTOUT_BYTES, prepareCutout, TARGET_PIXELS } from '../../remove-background/cutout.ts';
import { decodePng, encodePng, pngSize } from '../../remove-background/png.ts';
import { makeImage, noise, rawPng, zlib } from './helpers.ts';

/** Garment in the middle third, transparent around it. */
const garment = (width: number, height: number, pixel: () => number[]) =>
  makeImage(width, height, (x, y) =>
    x >= width / 3 && x < (2 * width) / 3 && y >= height / 4 && y < (3 * height) / 4
      ? pixel()
      : [0, 0, 0, 0]
  );

describe('prepareCutout', () => {
  test('keeps a small cutout as is and measures its opaque area', async () => {
    const png = await encodePng(garment(300, 400, () => [120, 60, 30, 255]), zlib.deflate);
    const cutout = await prepareCutout(png, zlib);
    assert.ok(cutout);
    assert.equal(cutout.bytes, png);
    assert.deepEqual({ width: cutout.width, height: cutout.height }, { width: 300, height: 400 });
    assert.deepEqual(cutout.alphaBox, { x: 100 / 300, y: 0.25, width: 100 / 300, height: 0.5 });
  });

  test('shrinks a large cutout to about 1.5 Mpx with the same proportions', async () => {
    const png = await encodePng(garment(1800, 2400, () => [200, 200, 200, 255]), zlib.deflate);
    const cutout = await prepareCutout(png, zlib);
    assert.ok(cutout);
    assert.ok(cutout.width * cutout.height <= TARGET_PIXELS);
    assert.ok(cutout.width * cutout.height > TARGET_PIXELS * 0.99);
    assert.ok(Math.abs(cutout.width / cutout.height - 0.75) < 0.01);
    assert.deepEqual(pngSize(cutout.bytes), { width: cutout.width, height: cutout.height });
    assert.ok(cutout.alphaBox && Math.abs(cutout.alphaBox.y - 0.25) < 0.01);
  });

  test('keeps shrinking until the PNG weighs 5 MB at most', async () => {
    const random = noise(3);
    const png = await encodePng(
      makeImage(1400, 1200, () => [random(), random(), random(), 255]),
      zlib.deflate
    );
    assert.ok(png.length > MAX_CUTOUT_BYTES);
    const cutout = await prepareCutout(png, zlib);
    assert.ok(cutout);
    assert.ok(cutout.bytes.length <= MAX_CUTOUT_BYTES);
    assert.ok(await decodePng(cutout.bytes, zlib.inflate));
  });

  test('uses a PNG it cannot read when it is light enough, without opaque box', async () => {
    const palette = rawPng(400, 300, { colorType: 3, rows: Array(300).fill(Array(400).fill(0)) });
    const cutout = await prepareCutout(palette, zlib);
    assert.deepEqual(cutout, { bytes: palette, width: 400, height: 300, alphaBox: null });
  });

  test('gives up on a file that is not a PNG', async () => {
    assert.equal(await prepareCutout(new Uint8Array([0xff, 0xd8, 0xff]), zlib), null);
  });
});
