import { Platform } from 'react-native';

import { getTryOnCutoutModule } from '../../modules/tryon-cutout';
import {
  CUTOUT_SOURCE_MAX_BYTES,
  cutoutSourcePath,
  cutoutSupportProblem,
  cutoutWithinBudget,
  type AlphaBox,
} from '@/features/tryon/background-removal';
import { isNativeModuleAvailable, OUTDATED_BUILD_MESSAGE } from '@/lib/native-modules';
import type { PickedFile } from '@/services/admin-image-picker';
import { uploadImage } from '@/services/products';
import { TRYON_IMAGE_RULES } from '@/types/product';

export interface CutoutResult {
  /** Local cutout PNG, ready for validateTryOnFile and the anchor editor. */
  file: PickedFile;
  /** Public URL of the cutout already stored in the bucket. */
  uploadedUrl: string;
  /** Public URL of the original photo (US20 « Restaurer »). */
  sourceImageUrl: string;
  alphaBox: AlphaBox | null;
}

/** Why the automatic cutout cannot run on this phone (or this build), null when it can. */
export function cutoutUnavailableReason(): string | null {
  const unsupported = cutoutSupportProblem(Platform.OS, Platform.Version);
  if (unsupported) return unsupported;
  return isNativeModuleAvailable('cutout') ? null : OUTDATED_BUILD_MESSAGE;
}

/**
 * US19 : détoure la photo du vêtement sur le téléphone (gratuit, sans clé ni serveur), puis
 * envoie la photo d'origine (conservée pour US20) et le PNG détouré dans le bucket.
 */
export async function removeBackground(productId: string, source: PickedFile): Promise<CutoutResult> {
  const sourcePath = cutoutSourcePath(productId, source.mimeType);
  if (!sourcePath) throw new Error('La photo doit être au format JPG ou PNG.');
  if (source.fileSize !== null && source.fileSize > CUTOUT_SOURCE_MAX_BYTES) {
    throw new Error('Photo trop lourde : 12 Mo maximum.');
  }
  const unsupported = cutoutSupportProblem(Platform.OS, Platform.Version);
  if (unsupported) throw new Error(unsupported);
  const cutoutModule = getTryOnCutoutModule();
  if (!cutoutModule) throw new Error(OUTDATED_BUILD_MESSAGE);

  const cutout = await cutoutWithinBudget(
    (maxPixels) => cutoutModule.removeBackgroundAsync(source.uri, maxPixels),
    TRYON_IMAGE_RULES.maxBytes
  );

  const stamp = Date.now();
  const [sourceImageUrl, uploadedUrl] = await Promise.all([
    uploadImage(source.uri, sourcePath, source.mimeType),
    uploadImage(cutout.uri, `${productId}/tryon-cutout-${stamp}.png`, 'image/png'),
  ]);

  return {
    file: {
      uri: cutout.uri,
      mimeType: 'image/png',
      width: cutout.width,
      height: cutout.height,
      fileSize: cutout.fileSize,
    },
    uploadedUrl,
    // Cache-busting: the source keeps the same path when it is replaced.
    sourceImageUrl: `${sourceImageUrl}?v=${stamp}`,
    alphaBox: cutout.alphaBox,
  };
}
