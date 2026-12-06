import type { AnchorKind, NormalizedPoint, ProductCategory } from '@/types/product';

/** US10 : partie du corps proposée par défaut selon la catégorie du produit. */
export function defaultAnchorKind(category: ProductCategory): AnchorKind {
  if (category === 'bas') return 'hips';
  if (category === 'accessoire') return 'head';
  return 'shoulders';
}

export const ANCHOR_KIND_LABELS: Record<AnchorKind, string> = {
  shoulders: 'Épaules',
  hips: 'Hanches',
  head: 'Tête',
};

/** Names of point A (screen left) and point B (screen right) for each kind. */
export const ANCHOR_POINT_LABELS: Record<AnchorKind, { left: string; right: string }> = {
  shoulders: { left: 'Épaule gauche', right: 'Épaule droite' },
  hips: { left: 'Hanche gauche', right: 'Hanche droite' },
  head: { left: 'Oreille gauche', right: 'Oreille droite' },
};

/** Shown over the live camera while the body points can't be seen. */
export const LIVE_HINTS: Record<AnchorKind, string> = {
  shoulders: 'Reculez et placez-vous face à la caméra, épaules visibles.',
  hips: 'Reculez pour que vos hanches soient visibles.',
  head: 'Tournez la tête face à la caméra, oreilles dégagées.',
};

/** Shown under a photo where the body points weren't found. */
export const PHOTO_HINTS: Record<AnchorKind, string> = {
  shoulders: 'Épaules non visibles : reprenez la photo de face, épaules dégagées.',
  hips: 'Hanches non visibles : prenez une photo en pied, de face.',
  head: 'Tête non détectée : prenez une photo de face, oreilles dégagées.',
};

export interface AnchorPoints {
  leftShoulder: NormalizedPoint;
  rightShoulder: NormalizedPoint;
}

/** Starting points in the anchor editor when nothing better is known. */
export function defaultAnchors(kind: AnchorKind): AnchorPoints {
  if (kind === 'hips') return { leftShoulder: { x: 0.3, y: 0.12 }, rightShoulder: { x: 0.7, y: 0.12 } };
  if (kind === 'head') return { leftShoulder: { x: 0.15, y: 0.6 }, rightShoulder: { x: 0.85, y: 0.6 } };
  return { leftShoulder: { x: 0.3, y: 0.2 }, rightShoulder: { x: 0.7, y: 0.2 } };
}
