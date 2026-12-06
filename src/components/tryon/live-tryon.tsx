import * as ImagePicker from 'expo-image-picker';
import { PoseCameraView, type InferenceError, type PoseFrame } from 'expo-mediapipe-pose';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GarmentOverlay } from '@/components/tryon/garment-overlay';
import { Button } from '@/components/ui/button';
import { ScreenState } from '@/components/ui/screen-state';
import { Spacing } from '@/constants/theme';
import { LIVE_HINTS } from '@/features/tryon/anchor-kinds';
import {
  fitGarmentToAnchors,
  garmentSpecOf,
  smoothAnchors,
  type AnchorPair,
  type GarmentPlacement,
} from '@/features/tryon/garment-fit';
import { anchorsInView, type Size } from '@/features/tryon/pose-anchors';
import type { TryOnMode } from '@/services/tryon-events';
import type { AnchorKind, TryOnImage } from '@/types/product';

interface LiveTryOnProps {
  garment: TryOnImage;
  /** US17 : appelé une fois par vêtement, au premier placement sur le corps. */
  onTried?: (productId: string, mode: TryOnMode) => void;
}

/** Weight of the newest frame in the body points smoothing (US07). */
const SMOOTHING_ALPHA = 0.45;
/** Hide the garment if the body points weren't seen for this long. */
const LOST_TRACKING_MS = 600;

type Permission = 'pending' | 'granted' | 'denied';

const ERROR_MESSAGES: Partial<Record<InferenceError['code'], string>> = {
  cameraPermission: 'Accès à la caméra refusé.',
  cameraConfiguration: 'Cette caméra n’est pas prise en charge.',
  modelInitialization: 'Le modèle de détection n’a pas pu démarrer.',
};

/** US07 : le vêtement suit les mouvements du client en temps réel (US10 : épaules, hanches ou tête). */
export function LiveTryOn({ garment, onTried }: LiveTryOnProps) {
  const [permission, setPermission] = useState<Permission>('pending');
  const [isFocused, setIsFocused] = useState(true);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [placement, setPlacement] = useState<GarmentPlacement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraKey, setCameraKey] = useState(0);

  const viewSize = useRef<Size>({ width: 0, height: 0 });
  const smoothed = useRef<AnchorPair | null>(null);
  const smoothedKind = useRef<AnchorKind>(garment.anchorKind);
  const lastSeenAt = useRef(0);
  const triedProductId = useRef<string | null>(null);

  useEffect(() => {
    ImagePicker.requestCameraPermissionsAsync().then(({ status }) =>
      setPermission(status === 'granted' ? 'granted' : 'denied')
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, [])
  );

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    viewSize.current = { width, height };
  };

  const onLandmark = (frame: PoseFrame) => {
    const imageSize = { width: frame.additionalData.width, height: frame.additionalData.height };
    const kind = garment.anchorKind;
    // Another body part (US08 garment switch): don't ease from the previous points.
    if (smoothedKind.current !== kind) {
      smoothedKind.current = kind;
      smoothed.current = null;
    }
    const body = anchorsInView(frame, kind, imageSize, viewSize.current);
    const now = Date.now();

    if (!body) {
      if (now - lastSeenAt.current > LOST_TRACKING_MS) {
        smoothed.current = null;
        setPlacement(null);
      }
      return;
    }

    lastSeenAt.current = now;
    smoothed.current = smoothAnchors(smoothed.current, body, SMOOTHING_ALPHA);
    const next = fitGarmentToAnchors(smoothed.current, garmentSpecOf(garment));
    setPlacement(next);
    if (next && triedProductId.current !== garment.productId) {
      triedProductId.current = garment.productId;
      onTried?.(garment.productId, 'live');
    }
  };

  const resetTracking = () => {
    smoothed.current = null;
    setPlacement(null);
  };

  if (permission === 'pending') {
    return <ScreenState kind="loading" message="Demande d’accès à la caméra…" />;
  }
  if (permission === 'denied') {
    return (
      <ScreenState
        kind="error"
        message="L’essayage en direct a besoin de la caméra. Autorisez-la dans les réglages du téléphone."
      />
    );
  }
  if (error) {
    return (
      <ScreenState
        kind="error"
        message={error}
        actionLabel="Réessayer"
        onAction={() => {
          setError(null);
          resetTracking();
          setCameraKey((key) => key + 1);
        }}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.camera} onLayout={onLayout}>
        <PoseCameraView
          key={cameraKey}
          style={StyleSheet.absoluteFill}
          isActive={isFocused}
          cameraFacing={facing}
          skeleton={false}
          frameLimit={30}
          callbackFps={30}
          onLandmark={onLandmark}
          onCameraConfigured={resetTracking}
          onInferenceError={(failure) =>
            setError(ERROR_MESSAGES[failure.code] ?? 'La caméra s’est arrêtée de façon inattendue.')
          }
        />
        {placement ? <GarmentOverlay imageUrl={garment.imageUrl} placement={placement} /> : null}
        {!placement ? (
          <View style={styles.hintBox}>
            <ThemedText
              type="smallBold"
              style={styles.hintText}
              accessibilityLiveRegion="polite">
              {LIVE_HINTS[garment.anchorKind]}
            </ThemedText>
          </View>
        ) : null}
      </View>
      <Button
        label={facing === 'front' ? 'Caméra arrière' : 'Caméra avant'}
        variant="secondary"
        onPress={() => setFacing((value) => (value === 'front' ? 'back' : 'front'))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: Spacing.three,
  },
  camera: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  hintBox: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.three,
    padding: Spacing.two,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  hintText: {
    color: '#FFFFFF',
    textAlign: 'center',
  },
});
