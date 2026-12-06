import { File, Paths } from 'expo-file-system';

import {
  CUTOUT_SOURCE_MAX_BYTES,
  cutoutSourcePath,
  parseCutoutResponse,
  type AlphaBox,
} from '@/features/tryon/background-removal';
import { getSupabase } from '@/lib/supabase';
import type { PickedFile } from '@/services/admin-image-picker';
import { uploadImage } from '@/services/products';

const FUNCTION_NAME = 'remove-background';

export interface CutoutResult {
  /** Local copy of the cutout PNG, ready for validateTryOnFile and the anchor editor. */
  file: PickedFile;
  /** Public URL of the cutout already stored in the bucket. */
  uploadedUrl: string;
  /** Public URL of the original photo (US20 « Restaurer »). */
  sourceImageUrl: string;
  alphaBox: AlphaBox | null;
}

/** Reads the `{ error }` message sent by the Edge Function, when there is one. */
async function functionErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: unknown })?.context;
  if (context instanceof Response) {
    if (context.status === 404) {
      return 'Le service de détourage n’est pas encore déployé (Edge Function remove-background).';
    }
    try {
      const body = (await context.json()) as { error?: unknown };
      if (typeof body.error === 'string') return body.error;
    } catch {
      // Not JSON: fall through to the generic message.
    }
  }
  return 'Le détourage automatique a échoué. Vérifiez votre connexion et réessayez.';
}

/**
 * US19 : envoie la photo du vêtement (conservée pour US20), la fait détourer par
 * l'Edge Function `remove-background` et rapatrie le PNG sur le téléphone.
 */
export async function removeBackground(productId: string, source: PickedFile): Promise<CutoutResult> {
  const sourcePath = cutoutSourcePath(productId, source.mimeType);
  if (!sourcePath) throw new Error('La photo doit être au format JPG ou PNG.');
  if (source.fileSize !== null && source.fileSize > CUTOUT_SOURCE_MAX_BYTES) {
    throw new Error('Photo trop lourde : 12 Mo maximum.');
  }

  const sourceImageUrl = await uploadImage(source.uri, sourcePath, source.mimeType);

  const { data, error } = await getSupabase().functions.invoke(FUNCTION_NAME, {
    body: { productId, sourcePath },
  });
  if (error) throw new Error(await functionErrorMessage(error));
  const cutout = parseCutoutResponse(data);

  const local = await File.downloadFileAsync(
    cutout.url,
    new File(Paths.cache, `tryon-cutout-${Date.now()}.png`)
  );

  return {
    file: {
      uri: local.uri,
      mimeType: 'image/png',
      width: cutout.width,
      height: cutout.height,
      fileSize: local.size ?? null,
    },
    uploadedUrl: cutout.url,
    // Cache-busting: the source keeps the same path when it is replaced.
    sourceImageUrl: `${sourceImageUrl}?v=${Date.now()}`,
    alphaBox: cutout.alphaBox,
  };
}
