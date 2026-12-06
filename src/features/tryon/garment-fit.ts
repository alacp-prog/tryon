import type { NormalizedPoint, TryOnImage } from '@/types/product';

export interface Point {
  x: number;
  y: number;
}

export interface GarmentSpec {
  width: number;
  height: number;
  /** Point A / point B as seen on the garment image (screen-left / screen-right), 0..1. */
  leftAnchor: NormalizedPoint;
  rightAnchor: NormalizedPoint;
}

export interface GarmentPlacement {
  left: number;
  top: number;
  width: number;
  height: number;
  rotationDeg: number;
  /** Pivot of the rotation, relative to the garment box, in pixels. */
  originX: number;
  originY: number;
}

/** US10 : the two body points the garment is fitted on (shoulders, hips or ears). */
export interface AnchorPair {
  left: Point;
  right: Point;
}

/** Garment geometry of a try-on image (its two anchors are points A / B). */
export function garmentSpecOf(image: TryOnImage): GarmentSpec {
  return {
    width: image.imageWidth,
    height: image.imageHeight,
    leftAnchor: image.leftShoulder,
    rightAnchor: image.rightShoulder,
  };
}

const MIN_ANCHOR_DISTANCE_PX = 8;

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Orders two body points by their on-screen x so they match the garment anchors. */
export function orderAnchors(a: Point, b: Point): AnchorPair {
  return a.x <= b.x ? { left: a, right: b } : { left: b, right: a };
}

/**
 * Computes where to draw the garment so its two anchors land on the two body points
 * (shoulders, hips or ears — US10). Returns null when the points are too close to give a
 * stable scale.
 */
export function fitGarmentToAnchors(
  body: AnchorPair,
  garment: GarmentSpec
): GarmentPlacement | null {
  const bodyDistance = distance(body.left, body.right);
  const anchorLeft = {
    x: garment.leftAnchor.x * garment.width,
    y: garment.leftAnchor.y * garment.height,
  };
  const anchorRight = {
    x: garment.rightAnchor.x * garment.width,
    y: garment.rightAnchor.y * garment.height,
  };
  const garmentDistance = distance(anchorLeft, anchorRight);

  if (bodyDistance < MIN_ANCHOR_DISTANCE_PX || garmentDistance <= 0) {
    return null;
  }

  const scale = bodyDistance / garmentDistance;
  const bodyAngle = Math.atan2(body.right.y - body.left.y, body.right.x - body.left.x);
  const garmentAngle = Math.atan2(anchorRight.y - anchorLeft.y, anchorRight.x - anchorLeft.x);
  const originX = anchorLeft.x * scale;
  const originY = anchorLeft.y * scale;

  return {
    left: body.left.x - originX,
    top: body.left.y - originY,
    width: garment.width * scale,
    height: garment.height * scale,
    rotationDeg: ((bodyAngle - garmentAngle) * 180) / Math.PI,
    originX,
    originY,
  };
}

/** Beyond this jump (relative to the anchor distance) the person moved: snap instead of easing. */
const SNAP_RATIO = 0.8;

function lerp(from: Point, to: Point, alpha: number): Point {
  return { x: from.x + (to.x - from.x) * alpha, y: from.y + (to.y - from.y) * alpha };
}

/**
 * Exponential smoothing of the body points to remove detector jitter (US07).
 * `alpha` in (0, 1]: higher follows faster, lower is steadier.
 */
export function smoothAnchors(
  previous: AnchorPair | null,
  next: AnchorPair,
  alpha: number
): AnchorPair {
  if (!previous) return next;
  const width = Math.max(distance(next.left, next.right), MIN_ANCHOR_DISTANCE_PX);
  const jump = Math.max(distance(previous.left, next.left), distance(previous.right, next.right));
  if (jump > width * SNAP_RATIO) return next;

  const clamped = Math.min(Math.max(alpha, 0.01), 1);
  return {
    left: lerp(previous.left, next.left, clamped),
    right: lerp(previous.right, next.right, clamped),
  };
}
