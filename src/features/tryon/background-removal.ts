import { z } from 'zod';

import type { NormalizedPoint } from '@/types/product';

/** Bounding box (0..1) of the opaque pixels of a cutout, as reported by the Edge Function. */
export interface AlphaBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SuggestedAnchors {
  leftShoulder: NormalizedPoint;
  rightShoulder: NormalizedPoint;
}

const unit = z.number().min(0).max(1);

const cutoutResponseSchema = z.object({
  url: z.url(),
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alphaBox: z.object({ x: unit, y: unit, width: unit, height: unit }).nullable().catch(null),
});

export type CutoutResponse = z.infer<typeof cutoutResponseSchema>;

/** US19 : the source photo accepted by the Edge Function (JPG or PNG). */
export const CUTOUT_SOURCE_TYPES = ['image/jpeg', 'image/png'] as const;
export const CUTOUT_SOURCE_MAX_BYTES = 12 * 1024 * 1024;

/** Storage path of the original photo, kept for the manual correction (US20). */
export function cutoutSourcePath(productId: string, mimeType: string): string | null {
  if (mimeType === 'image/png') return `${productId}/tryon-source.png`;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') return `${productId}/tryon-source.jpg`;
  return null;
}

/** Validates the Edge Function answer; throws a readable error if it is malformed. */
export function parseCutoutResponse(data: unknown): CutoutResponse {
  const parsed = cutoutResponseSchema.safeParse(data);
  if (!parsed.success) throw new Error('Réponse du détourage illisible.');
  return parsed.data;
}

/** Below this size the box is too unreliable to place anchors from. */
const MIN_BOX_SIZE = 0.05;
/** Shoulders of a garment photographed from the front, relative to its bounding box. */
const SHOULDER_X = 0.24;
const SHOULDER_Y = 0.09;

const round = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * 1000) / 1000;

/**
 * US19 : default shoulder anchors from the cutout's opaque area, so the manager only
 * has to fine-tune them. Returns null when there is no usable box (keep the defaults).
 */
export function suggestAnchors(alphaBox: AlphaBox | null): SuggestedAnchors | null {
  if (!alphaBox || alphaBox.width < MIN_BOX_SIZE || alphaBox.height < MIN_BOX_SIZE) return null;
  const y = round(alphaBox.y + alphaBox.height * SHOULDER_Y);
  return {
    leftShoulder: { x: round(alphaBox.x + alphaBox.width * SHOULDER_X), y },
    rightShoulder: { x: round(alphaBox.x + alphaBox.width * (1 - SHOULDER_X)), y },
  };
}
