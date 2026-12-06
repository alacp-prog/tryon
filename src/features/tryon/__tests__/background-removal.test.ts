import {
  CUTOUT_PIXEL_BUDGETS,
  cutoutErrorMessage,
  cutoutSourcePath,
  cutoutSupportProblem,
  cutoutWithinBudget,
  parseDeviceCutout,
  suggestAnchors,
} from '@/features/tryon/background-removal';

describe('cutoutSourcePath (US19)', () => {
  it('keeps the extension of the original photo', () => {
    expect(cutoutSourcePath('p1', 'image/jpeg')).toBe('p1/tryon-source.jpg');
    expect(cutoutSourcePath('p1', 'image/png')).toBe('p1/tryon-source.png');
  });

  it('refuses other formats', () => {
    expect(cutoutSourcePath('p1', 'image/heic')).toBeNull();
  });
});

describe('parseDeviceCutout (US19)', () => {
  const valid = {
    uri: 'file:///data/user/0/app/cache/tryon-cutout/cutout-1.png',
    width: 900,
    height: 1200,
    fileSize: 2_000_000,
    alphaBox: { x: 0.1, y: 0.05, width: 0.8, height: 0.9 },
  };

  it('accepts what the native module returns', () => {
    expect(parseDeviceCutout(valid)).toEqual(valid);
  });

  it('ignores a malformed alpha box instead of failing', () => {
    expect(parseDeviceCutout({ ...valid, alphaBox: { x: 3 } }).alphaBox).toBeNull();
    expect(parseDeviceCutout({ ...valid, alphaBox: undefined }).alphaBox).toBeNull();
  });

  it('rejects a result without a usable local image', () => {
    const message = 'Résultat du détourage illisible.';
    expect(() => parseDeviceCutout({ ...valid, width: 0 })).toThrow(message);
    expect(() => parseDeviceCutout({ ...valid, uri: 'https://x.test/a.png' })).toThrow(message);
    expect(() => parseDeviceCutout({ ...valid, fileSize: -1 })).toThrow(message);
    expect(() => parseDeviceCutout(null)).toThrow(message);
  });
});

describe('cutoutErrorMessage (US19)', () => {
  it('explains each native error code in French', () => {
    expect(cutoutErrorMessage({ code: 'ERR_CUTOUT_NO_SUBJECT' })).toMatch(/Aucun vêtement détecté/);
    expect(cutoutErrorMessage({ code: 'ERR_CUTOUT_MODEL' })).toMatch(/services Google Play/);
    expect(cutoutErrorMessage({ code: 'ERR_CUTOUT_UNSUPPORTED' })).toMatch(/iOS 17/);
    expect(cutoutErrorMessage({ code: 'ERR_CUTOUT_SOURCE' })).toMatch(/photo n’a pas pu être lue/);
  });

  it('falls back to a generic message', () => {
    const generic = 'Le détourage automatique a échoué. Réessayez avec une autre photo.';
    expect(cutoutErrorMessage(new Error('boom'))).toBe(generic);
    expect(cutoutErrorMessage({ code: 'toString' })).toBe(generic);
    expect(cutoutErrorMessage(null)).toBe(generic);
  });
});

describe('cutoutSupportProblem (US19)', () => {
  it('accepts Android and iOS 17 or later', () => {
    expect(cutoutSupportProblem('android', 34)).toBeNull();
    expect(cutoutSupportProblem('ios', '17.0')).toBeNull();
    expect(cutoutSupportProblem('ios', '18.2')).toBeNull();
  });

  it('explains why older iOS versions and the web cannot cut out', () => {
    expect(cutoutSupportProblem('ios', '16.4')).toMatch(/iOS 17/);
    expect(cutoutSupportProblem('web', '')).toMatch(/application mobile/);
  });
});

describe('cutoutWithinBudget (US19)', () => {
  const MAX_BYTES = 5 * 1024 * 1024;
  const result = (fileSize: number) => ({
    uri: 'file:///cache/cutout.png',
    width: 600,
    height: 800,
    fileSize,
    alphaBox: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
  });

  it('keeps the first cutout that fits in the size limit', async () => {
    const run = jest.fn(async () => result(1_000_000));
    await expect(cutoutWithinBudget(run, MAX_BYTES)).resolves.toEqual(result(1_000_000));
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(CUTOUT_PIXEL_BUDGETS[0]);
  });

  it('retries with fewer pixels while the PNG is too heavy', async () => {
    const run = jest.fn(async (maxPixels: number) =>
      result(maxPixels > CUTOUT_PIXEL_BUDGETS[1] ? MAX_BYTES + 1 : 3_000_000)
    );
    await expect(cutoutWithinBudget(run, MAX_BYTES)).resolves.toEqual(result(3_000_000));
    expect(run.mock.calls.map(([maxPixels]) => maxPixels)).toEqual(CUTOUT_PIXEL_BUDGETS.slice(0, 2));
  });

  it('gives up when even the smallest budget is too heavy', async () => {
    const run = jest.fn(async () => result(MAX_BYTES + 1));
    await expect(cutoutWithinBudget(run, MAX_BYTES)).rejects.toThrow('5 Mo maximum');
    expect(run).toHaveBeenCalledTimes(CUTOUT_PIXEL_BUDGETS.length);
  });

  it('turns a native error into a readable message, without retrying', async () => {
    const run = jest.fn(async () => {
      throw Object.assign(new Error('No subject found.'), { code: 'ERR_CUTOUT_NO_SUBJECT' });
    });
    await expect(cutoutWithinBudget(run, MAX_BYTES)).rejects.toThrow(/Aucun vêtement détecté/);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('suggestAnchors (US19)', () => {
  it('places both shoulders symmetrically near the top of the garment', () => {
    expect(suggestAnchors({ x: 0, y: 0, width: 1, height: 1 })).toEqual({
      leftShoulder: { x: 0.24, y: 0.09 },
      rightShoulder: { x: 0.76, y: 0.09 },
    });
  });

  it('follows the garment inside a larger image', () => {
    const anchors = suggestAnchors({ x: 0.2, y: 0.1, width: 0.5, height: 0.8 })!;
    expect(anchors.leftShoulder).toEqual({ x: 0.32, y: 0.172 });
    expect(anchors.rightShoulder).toEqual({ x: 0.58, y: 0.172 });
    expect(anchors.leftShoulder.x).toBeLessThan(anchors.rightShoulder.x);
  });

  it('adapts to the body part (US10)', () => {
    const box = { x: 0, y: 0, width: 1, height: 1 };
    expect(suggestAnchors(box, 'hips')).toEqual({
      leftShoulder: { x: 0.25, y: 0.12 },
      rightShoulder: { x: 0.75, y: 0.12 },
    });
    expect(suggestAnchors(box, 'head')?.leftShoulder).toEqual({ x: 0.12, y: 0.55 });
  });

  it('returns null without a usable box', () => {
    expect(suggestAnchors(null)).toBeNull();
    expect(suggestAnchors({ x: 0.5, y: 0.5, width: 0.01, height: 0.5 })).toBeNull();
  });
});
