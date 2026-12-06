import {
  getLandmark,
  projectLandmark,
  type Landmark,
  type LandmarkName,
} from 'expo-mediapipe-pose/core';

import { orderAnchors, type AnchorPair } from '@/features/tryon/garment-fit';
import type { AnchorKind } from '@/types/product';

export const MIN_ANCHOR_VISIBILITY = 0.5;

export interface Size {
  width: number;
  height: number;
}

/** US10 : landmarks MediaPipe utilisés pour chaque partie du corps. */
export const LANDMARKS_BY_KIND: Record<AnchorKind, readonly [LandmarkName, LandmarkName]> = {
  shoulders: ['leftShoulder', 'rightShoulder'],
  hips: ['leftHip', 'rightHip'],
  head: ['leftEar', 'rightEar'],
};

function isVisible(landmark: Landmark | undefined): landmark is Landmark {
  if (!landmark) return false;
  return (landmark.visibility ?? 0) >= MIN_ANCHOR_VISIBILITY;
}

/**
 * Extracts the two body points matching `kind` and projects them into an aspect-fill view
 * (same mapping as the camera preview and an `expo-image` with contentFit="cover").
 * Returns null when one of them isn't visible enough.
 */
export function anchorsInView(
  pose: { landmarks: readonly Landmark[] },
  kind: AnchorKind,
  imageSize: Size,
  viewSize: Size
): AnchorPair | null {
  if (viewSize.width <= 0 || viewSize.height <= 0) return null;
  if (imageSize.width <= 0 || imageSize.height <= 0) return null;

  const frame = { landmarks: [...pose.landmarks] };
  const [leftName, rightName] = LANDMARKS_BY_KIND[kind];
  const left = getLandmark(frame, leftName);
  const right = getLandmark(frame, rightName);
  if (!isVisible(left) || !isVisible(right)) return null;

  return orderAnchors(
    projectLandmark(left, imageSize, viewSize),
    projectLandmark(right, imageSize, viewSize)
  );
}
