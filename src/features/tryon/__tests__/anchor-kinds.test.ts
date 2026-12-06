import {
  ANCHOR_KIND_LABELS,
  ANCHOR_POINT_LABELS,
  defaultAnchorKind,
  defaultAnchors,
  LIVE_HINTS,
  PHOTO_HINTS,
} from '@/features/tryon/anchor-kinds';
import { ANCHOR_KINDS, anchorsSchema } from '@/types/product';

describe('defaultAnchorKind (US10)', () => {
  it.each([
    ['haut', 'shoulders'],
    ['robe', 'shoulders'],
    ['veste', 'shoulders'],
    ['bas', 'hips'],
    ['accessoire', 'head'],
  ] as const)('%s → %s', (category, kind) => {
    expect(defaultAnchorKind(category)).toBe(kind);
  });
});

describe('anchor kind texts (US10)', () => {
  it('has a label, point names and hints for every kind', () => {
    for (const kind of ANCHOR_KINDS) {
      expect(ANCHOR_KIND_LABELS[kind]).toBeTruthy();
      expect(ANCHOR_POINT_LABELS[kind].left).toMatch(/gauche/);
      expect(ANCHOR_POINT_LABELS[kind].right).toMatch(/droite/);
      expect(LIVE_HINTS[kind]).toBeTruthy();
      expect(PHOTO_HINTS[kind]).toBeTruthy();
    }
    expect(LIVE_HINTS.hips).toBe('Reculez pour que vos hanches soient visibles.');
  });
});

describe('defaultAnchors (US10)', () => {
  it('gives valid points (A left of B) for every kind', () => {
    for (const kind of ANCHOR_KINDS) {
      expect(anchorsSchema.safeParse(defaultAnchors(kind)).success).toBe(true);
    }
  });

  it('keeps the historical shoulder defaults', () => {
    expect(defaultAnchors('shoulders')).toEqual({
      leftShoulder: { x: 0.3, y: 0.2 },
      rightShoulder: { x: 0.7, y: 0.2 },
    });
  });
});
