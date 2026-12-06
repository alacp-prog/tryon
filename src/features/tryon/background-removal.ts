import { z } from 'zod';

import type { AnchorKind, NormalizedPoint } from '@/types/product';

/** Bounding box (0..1) of the opaque pixels of a cutout, as reported by the native module. */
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

const deviceCutoutSchema = z.object({
  uri: z.string().startsWith('file://'),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fileSize: z.number().int().nonnegative(),
  alphaBox: z.object({ x: unit, y: unit, width: unit, height: unit }).nullable().catch(null),
});

/** PNG written in the phone's cache by the on-device cutout (module `TryOnCutout`). */
export type DeviceCutout = z.infer<typeof deviceCutoutSchema>;

/** US19 : the source photo kept for the manual correction (JPG or PNG). */
export const CUTOUT_SOURCE_TYPES = ['image/jpeg', 'image/png'] as const;
export const CUTOUT_SOURCE_MAX_BYTES = 12 * 1024 * 1024;

/**
 * Pixel budgets tried in turn: about 1.5 Mpx first (sharp enough for the try-on), smaller
 * ones only if the PNG exceeds the size limit of the try-on images.
 */
export const CUTOUT_PIXEL_BUDGETS = [1_500_000, 900_000, 500_000] as const;

/** Storage path of the original photo, kept for the manual correction (US20). */
export function cutoutSourcePath(productId: string, mimeType: string): string | null {
  if (mimeType === 'image/png') return `${productId}/tryon-source.png`;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') return `${productId}/tryon-source.jpg`;
  return null;
}

/** Validates what the native module returned; throws a readable error if it is malformed. */
export function parseDeviceCutout(data: unknown): DeviceCutout {
  const parsed = deviceCutoutSchema.safeParse(data);
  if (!parsed.success) throw new Error('Résultat du détourage illisible.');
  return parsed.data;
}

const CUTOUT_ERROR_MESSAGES: Record<string, string> = {
  ERR_CUTOUT_NO_SUBJECT:
    'Aucun vêtement détecté : photographiez-le en entier, bien éclairé, sur un fond uni.',
  ERR_CUTOUT_MODEL:
    'Le modèle de détourage n’a pas pu être téléchargé par les services Google Play. Vérifiez la connexion puis réessayez.',
  ERR_CUTOUT_UNSUPPORTED:
    'Le détourage automatique demande iOS 17 ou plus récent. Importez un PNG déjà détouré.',
  ERR_CUTOUT_SOURCE: 'La photo n’a pas pu être lue : choisissez une autre image.',
};

const GENERIC_CUTOUT_ERROR = 'Le détourage automatique a échoué. Réessayez avec une autre photo.';

/** French message for an error thrown by the native module (its `code` says what happened). */
export function cutoutErrorMessage(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && Object.hasOwn(CUTOUT_ERROR_MESSAGES, code)) {
    return CUTOUT_ERROR_MESSAGES[code];
  }
  return GENERIC_CUTOUT_ERROR;
}

/** Vision's foreground mask (iOS side) exists from iOS 17. */
const MIN_IOS_MAJOR = 17;

/** Why this device cannot cut out a photo, or null when it can. */
export function cutoutSupportProblem(os: string, version: string | number): string | null {
  if (os === 'android') return null;
  if (os === 'ios') {
    const major = Number.parseInt(String(version), 10);
    return major >= MIN_IOS_MAJOR ? null : CUTOUT_ERROR_MESSAGES.ERR_CUTOUT_UNSUPPORTED;
  }
  return 'Le détourage automatique n’est disponible que dans l’application mobile.';
}

/**
 * Runs the native cutout with the largest pixel budget whose PNG fits in `maxBytes`.
 * A native error stops at once (another budget would not help) with a readable message.
 */
export async function cutoutWithinBudget(
  run: (maxPixels: number) => Promise<unknown>,
  maxBytes: number,
  budgets: readonly number[] = CUTOUT_PIXEL_BUDGETS
): Promise<DeviceCutout> {
  for (const maxPixels of budgets) {
    let raw: unknown;
    try {
      raw = await run(maxPixels);
    } catch (error) {
      throw new Error(cutoutErrorMessage(error));
    }
    const cutout = parseDeviceCutout(raw);
    if (cutout.fileSize <= maxBytes) return cutout;
  }
  const megabytes = Math.round(maxBytes / (1024 * 1024));
  throw new Error(
    `L’image détourée reste trop lourde (${megabytes} Mo maximum) : essayez une photo plus simple.`
  );
}

/** Below this size the box is too unreliable to place anchors from. */
const MIN_BOX_SIZE = 0.05;
/**
 * Where points A / B usually sit on an item photographed from the front, relative to its
 * bounding box: shoulders of a top, hip joints of trousers, ears under a hat or glasses.
 */
const ANCHOR_RATIOS: Record<AnchorKind, { x: number; y: number }> = {
  shoulders: { x: 0.24, y: 0.09 },
  hips: { x: 0.25, y: 0.12 },
  head: { x: 0.12, y: 0.55 },
};

const round = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * 1000) / 1000;

/**
 * US19 (+ US10) : default anchors from the cutout's opaque area, so the manager only has to
 * fine-tune them. Returns null when there is no usable box (keep the defaults).
 */
export function suggestAnchors(
  alphaBox: AlphaBox | null,
  kind: AnchorKind = 'shoulders'
): SuggestedAnchors | null {
  if (!alphaBox || alphaBox.width < MIN_BOX_SIZE || alphaBox.height < MIN_BOX_SIZE) return null;
  const ratio = ANCHOR_RATIOS[kind];
  const y = round(alphaBox.y + alphaBox.height * ratio.y);
  return {
    leftShoulder: { x: round(alphaBox.x + alphaBox.width * ratio.x), y },
    rightShoulder: { x: round(alphaBox.x + alphaBox.width * (1 - ratio.x)), y },
  };
}
