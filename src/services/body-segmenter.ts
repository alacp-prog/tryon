import { Platform } from 'react-native';

import { getTryOnCutoutModule } from '../../modules/tryon-cutout';
import { boxCoverage, landmarksToBox } from '@/features/studio/body-box';
import { cutoutSupportProblem, cutoutWithinBudget } from '@/features/tryon/background-removal';
import { isNativeModuleAvailable } from '@/lib/native-modules';
import { ensureLocalFile } from '@/services/local-file';
import { TRYON_IMAGE_RULES } from '@/types/product';
import { BoundingBox, DetectionResult } from '@/types/body-detection';

interface BodyDetection {
  available: boolean;
  hasBody: boolean;
  bbox: BoundingBox | null;
}

const UNAVAILABLE: BodyDetection = {
  available: false,
  hasBody: false,
  bbox: null,
};

/** True when this phone (and this build) can remove the background on the device. */
export function isStudioCutoutAvailable(): boolean {
  return (
    cutoutSupportProblem(Platform.OS, Platform.Version) === null &&
    isNativeModuleAvailable('cutout')
  );
}

/** Real body detection with MediaPipe; reports `available: false` when the module is missing. */
async function detectBody(localUri: string): Promise<BodyDetection> {
  if (!isNativeModuleAvailable('pose')) return UNAVAILABLE;

  // Loaded lazily: the package registers native views at import time.
  const { analyzePoseImage } = await import('expo-mediapipe-pose');
  const detection = await analyzePoseImage(localUri, {
    maxImageDimension: 1024,
  });
  const bbox = landmarksToBox(detection.landmarks);
  return { available: true, hasBody: bbox !== null, bbox };
}

async function detectBodySafely(localUri: string): Promise<BodyDetection> {
  try {
    return await detectBody(localUri);
  } catch {
    return UNAVAILABLE;
  }
}

/** Transparent PNG of the person (on-device: ML Kit on Android, Vision on iOS 17+). */
async function cutOutPerson(localUri: string): Promise<string | null> {
  const cutoutModule = getTryOnCutoutModule();
  if (!cutoutModule || !isStudioCutoutAvailable()) return null;
  const cutout = await cutoutWithinBudget(
    (maxPixels) => cutoutModule.removeBackgroundAsync(localUri, maxPixels),
    TRYON_IMAGE_RULES.maxBytes
  );
  return cutout.uri;
}

/**
 * Analyses a photo on the device: detects the body and, when the phone supports it, removes
 * the background (free, no API key, no server). The studio colour is drawn behind the
 * transparent PNG, so changing it does not need a new cutout.
 */
export async function processOnDevice(imageUri: string): Promise<DetectionResult> {
  const startTime = Date.now();
  const localUri = Platform.OS === 'web' ? imageUri : await ensureLocalFile(imageUri, 'studio-source');

  const [body, cutoutUri] = await Promise.all([
    detectBodySafely(localUri),
    cutOutPerson(localUri),
  ]);

  return {
    originalUri: imageUri,
    processedUri: cutoutUri ?? imageUri,
    hasBody: body.hasBody,
    coverage: boxCoverage(body.bbox),
    bbox: body.bbox,
    processingTimeMs: Date.now() - startTime,
    backgroundRemoved: cutoutUri !== null,
    detectionAvailable: body.available,
  };
}
