import { requireOptionalNativeModule } from 'expo';

/**
 * US19 : détourage gratuit calculé sur le téléphone (Android : ML Kit Subject Segmentation,
 * iOS 17+ : Vision). Écrit un PNG transparent dans le cache et renvoie
 * `{ uri, width, height, fileSize, alphaBox }` (à valider avec parseDeviceCutout).
 */
interface TryOnCutoutNativeModule {
  removeBackgroundAsync(sourceUri: string, maxPixels: number): Promise<unknown>;
}

export const TRYON_CUTOUT_MODULE_NAME = 'TryOnCutout' as const;

/** Null on the web and in a binary built before this module was added. */
export function getTryOnCutoutModule(): TryOnCutoutNativeModule | null {
  return requireOptionalNativeModule<TryOnCutoutNativeModule>(TRYON_CUTOUT_MODULE_NAME);
}
