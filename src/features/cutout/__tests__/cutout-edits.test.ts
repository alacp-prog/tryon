import {
  BRUSH_MAX,
  checkerboardPath,
  clampPan,
  extendStroke,
  fitScale,
  nextZoom,
  previousZoom,
  sourceMatchesCutout,
  startStroke,
  undoStroke,
  viewportFor,
  viewToImage,
  type Stroke,
} from '@/features/cutout/cutout-edits';

const image = { width: 1000, height: 2000 };
const view = { width: 300, height: 300 };

describe('viewport (US20)', () => {
  it('fits the whole image in the view', () => {
    expect(fitScale(image, view)).toBeCloseTo(0.15);
    expect(fitScale({ width: 0, height: 10 }, view)).toBe(0);
  });

  it('centers the image and maps touches back to image pixels', () => {
    const viewport = viewportFor(image, view, 1, { x: 0, y: 0 });
    expect(viewport.offsetX).toBeCloseTo(75);
    expect(viewport.offsetY).toBeCloseTo(0);
    expect(viewToImage({ x: 150, y: 150 }, viewport)).toEqual({ x: 500, y: 1000 });
  });

  it('keeps the zoomed image covering the view when panning', () => {
    // Zoom ×2: image is 300×600 on screen, so it can move 0 px sideways and 150 px vertically.
    expect(clampPan({ x: 500, y: -500 }, image, view, 2)).toEqual({ x: 0, y: -150 });
    const viewport = viewportFor(image, view, 2, { x: 0, y: 1000 });
    expect(viewport.offsetY).toBeCloseTo(0);
  });
});

describe('strokes (US20)', () => {
  const viewport = viewportFor(image, view, 1, { x: 0, y: 0 });

  it('stores the brush width in image pixels', () => {
    const stroke = startStroke('erase', 30, { x: 75, y: 0 }, viewport);
    expect(stroke.width).toBeCloseTo(200);
    expect(stroke.points).toEqual([{ x: 0, y: 0 }]);
  });

  it('clamps the brush size', () => {
    expect(startStroke('restore', 999, { x: 75, y: 0 }, viewport).width).toBeCloseTo(
      BRUSH_MAX / 0.15
    );
  });

  it('appends points without mutating, and skips jitter', () => {
    const stroke = startStroke('erase', 20, { x: 75, y: 0 }, viewport);
    const longer = extendStroke(stroke, { x: 90, y: 30 }, viewport);
    expect(longer.points).toHaveLength(2);
    expect(stroke.points).toHaveLength(1);
    expect(extendStroke(longer, { x: 90.5, y: 30.5 }, viewport)).toBe(longer);
  });

  it('undoes the last stroke only', () => {
    const a: Stroke = { tool: 'erase', width: 10, points: [{ x: 1, y: 1 }] };
    const b: Stroke = { tool: 'restore', width: 10, points: [{ x: 2, y: 2 }] };
    expect(undoStroke([a, b])).toEqual([a]);
    expect(undoStroke([])).toEqual([]);
  });
});

describe('zoom levels (US20)', () => {
  it('steps through the levels and stops at the ends', () => {
    expect(nextZoom(1)).toBe(1.5);
    expect(nextZoom(4)).toBe(4);
    expect(previousZoom(2)).toBe(1.5);
    expect(previousZoom(1)).toBe(1);
  });
});

describe('sourceMatchesCutout (US20)', () => {
  it('accepts the same proportions at another resolution', () => {
    expect(sourceMatchesCutout({ width: 3000, height: 4000 }, { width: 750, height: 1000 })).toBe(true);
  });

  it('refuses different proportions or unknown sizes', () => {
    expect(sourceMatchesCutout({ width: 4000, height: 3000 }, { width: 750, height: 1000 })).toBe(false);
    expect(sourceMatchesCutout({ width: 0, height: 0 }, { width: 750, height: 1000 })).toBe(false);
  });
});

describe('checkerboardPath (US20)', () => {
  it('draws every other cell', () => {
    expect(checkerboardPath({ width: 20, height: 20 }, 10)).toBe('M0 0h10v10h-10ZM10 10h10v10h-10Z');
  });

  it('is empty for unknown sizes', () => {
    expect(checkerboardPath({ width: 0, height: 20 }, 10)).toBe('');
  });
});
