import { LANDMARK_NAMES, type Landmark, type LandmarkName } from 'expo-mediapipe-pose/core';

import { anchorsInView, LANDMARKS_BY_KIND } from '@/features/tryon/pose-anchors';

const square = { width: 100, height: 100 };

/** Builds a 33-point pose where only the given landmarks are visible. */
function pose(points: Partial<Record<LandmarkName, { x: number; y: number }>>): {
  landmarks: Landmark[];
} {
  return {
    landmarks: LANDMARK_NAMES.map((name) => {
      const point = points[name];
      return point
        ? { x: point.x, y: point.y, z: 0, visibility: 0.9 }
        : { x: 0, y: 0, z: 0, visibility: 0.1 };
    }),
  };
}

describe('LANDMARKS_BY_KIND (US10)', () => {
  it('uses shoulders, hips and ears', () => {
    expect(LANDMARKS_BY_KIND).toEqual({
      shoulders: ['leftShoulder', 'rightShoulder'],
      hips: ['leftHip', 'rightHip'],
      head: ['leftEar', 'rightEar'],
    });
  });
});

describe('anchorsInView (US10)', () => {
  const body = pose({
    leftShoulder: { x: 0.7, y: 0.3 },
    rightShoulder: { x: 0.3, y: 0.3 },
    leftHip: { x: 0.6, y: 0.6 },
    rightHip: { x: 0.4, y: 0.6 },
  });

  it('projects the shoulders and orders them by screen x', () => {
    expect(anchorsInView(body, 'shoulders', square, square)).toEqual({
      left: { x: 30, y: 30 },
      right: { x: 70, y: 30 },
    });
  });

  it('projects the hips for trousers and skirts', () => {
    expect(anchorsInView(body, 'hips', square, square)).toEqual({
      left: { x: 40, y: 60 },
      right: { x: 60, y: 60 },
    });
  });

  it('returns null when the needed points are not visible', () => {
    expect(anchorsInView(body, 'head', square, square)).toBeNull();
    expect(anchorsInView(pose({ leftHip: { x: 0.5, y: 0.5 } }), 'hips', square, square)).toBeNull();
  });

  it('applies the aspect-fill mapping of the preview', () => {
    const ears = pose({ leftEar: { x: 0.6, y: 0.5 }, rightEar: { x: 0.4, y: 0.5 } });
    // 100×100 image in a 200×100 view: scaled ×2 and cropped vertically by 50 px.
    expect(anchorsInView(ears, 'head', square, { width: 200, height: 100 })).toEqual({
      left: { x: 80, y: 50 },
      right: { x: 120, y: 50 },
    });
  });

  it('returns null for unknown sizes', () => {
    expect(anchorsInView(body, 'shoulders', square, { width: 0, height: 0 })).toBeNull();
    expect(anchorsInView(body, 'shoulders', { width: 0, height: 10 }, square)).toBeNull();
  });
});
