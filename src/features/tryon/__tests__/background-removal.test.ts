import {
  cutoutSourcePath,
  parseCutoutResponse,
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

describe('parseCutoutResponse (US19)', () => {
  const valid = {
    url: 'https://x.supabase.co/storage/v1/object/public/product-images/p1/tryon-cutout-1.png',
    path: 'p1/tryon-cutout-1.png',
    width: 900,
    height: 1200,
    alphaBox: { x: 0.1, y: 0.05, width: 0.8, height: 0.9 },
  };

  it('accepts a well-formed answer', () => {
    expect(parseCutoutResponse(valid)).toEqual(valid);
  });

  it('ignores a malformed alpha box instead of failing', () => {
    expect(parseCutoutResponse({ ...valid, alphaBox: { x: 3 } }).alphaBox).toBeNull();
    expect(parseCutoutResponse({ ...valid, alphaBox: null }).alphaBox).toBeNull();
  });

  it('rejects an answer without a usable image', () => {
    expect(() => parseCutoutResponse({ ...valid, width: 0 })).toThrow('Réponse du détourage illisible.');
    expect(() => parseCutoutResponse({ error: 'boom' })).toThrow();
    expect(() => parseCutoutResponse(null)).toThrow();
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
