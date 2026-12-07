import { useEffect } from 'react';

import { processOnDevice } from '@/services/body-segmenter';
import { DetectionResult } from '@/types/body-detection';

interface BodyProcessorProps {
  imageUri: string | null;
  isProcessing: boolean;
  onResult: (result: DetectionResult) => void;
  onError: (error: string) => void;
}

/** Runs body detection and the on-device cutout whenever processing is requested. */
export function BodyProcessor({ imageUri, isProcessing, onResult, onError }: BodyProcessorProps) {
  useEffect(() => {
    if (!isProcessing || !imageUri) return;

    let isMounted = true;

    const process = async () => {
      try {
        const result = await processOnDevice(imageUri);
        if (isMounted) onResult(result);
      } catch (err: unknown) {
        if (isMounted) onError(err instanceof Error ? err.message : String(err));
      }
    };

    process();

    return () => {
      isMounted = false;
    };
  }, [isProcessing, imageUri, onResult, onError]);

  return null;
}
