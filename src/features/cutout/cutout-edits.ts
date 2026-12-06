/** US20 : modèle pur de l'éditeur de détourage (aucune dépendance native). */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export type BrushTool = 'erase' | 'restore';
export type CutoutTool = BrushTool | 'move';

/** One brush stroke, in pixels of the cutout image (so export is resolution-independent). */
export interface Stroke {
  tool: BrushTool;
  width: number;
  points: Point[];
}

/** Image → view mapping: view = image × scale + offset. */
export interface Viewport {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export const ZOOM_LEVELS = [1, 1.5, 2, 3, 4] as const;
export const BRUSH_MIN = 6;
export const BRUSH_MAX = 80;
export const BRUSH_DEFAULT = 24;
/** Ignore finger jitter smaller than this (view pixels) between two stroke points. */
export const MIN_POINT_DISTANCE_PX = 2;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Largest scale where the whole image fits the view (contentFit="contain"). */
export function fitScale(image: Size, view: Size): number {
  if (image.width <= 0 || image.height <= 0 || view.width <= 0 || view.height <= 0) return 0;
  return Math.min(view.width / image.width, view.height / image.height);
}

/** Keeps the zoomed image covering the view: it can't be dragged away. */
export function clampPan(pan: Point, image: Size, view: Size, zoom: number): Point {
  const scale = fitScale(image, view) * zoom;
  const maxX = Math.max(0, (image.width * scale - view.width) / 2);
  const maxY = Math.max(0, (image.height * scale - view.height) / 2);
  return { x: clamp(pan.x, -maxX, maxX), y: clamp(pan.y, -maxY, maxY) };
}

/** Image centered in the view, zoomed, then shifted by `pan` (view pixels). */
export function viewportFor(image: Size, view: Size, zoom: number, pan: Point): Viewport {
  const scale = fitScale(image, view) * zoom;
  const safePan = clampPan(pan, image, view, zoom);
  return {
    scale,
    offsetX: (view.width - image.width * scale) / 2 + safePan.x,
    offsetY: (view.height - image.height * scale) / 2 + safePan.y,
  };
}

export function viewToImage(point: Point, viewport: Viewport): Point {
  if (viewport.scale <= 0) return { x: 0, y: 0 };
  return {
    x: (point.x - viewport.offsetX) / viewport.scale,
    y: (point.y - viewport.offsetY) / viewport.scale,
  };
}

/** Starts a stroke; the brush size is chosen on screen, so zooming in gives finer edits. */
export function startStroke(tool: BrushTool, brushPx: number, at: Point, viewport: Viewport): Stroke {
  const scale = viewport.scale > 0 ? viewport.scale : 1;
  return { tool, width: clamp(brushPx, BRUSH_MIN, BRUSH_MAX) / scale, points: [viewToImage(at, viewport)] };
}

/** Appends a point (new stroke object), skipping moves too small to matter. */
export function extendStroke(stroke: Stroke, at: Point, viewport: Viewport): Stroke {
  const point = viewToImage(at, viewport);
  const last = stroke.points[stroke.points.length - 1];
  const minDistance = MIN_POINT_DISTANCE_PX / (viewport.scale > 0 ? viewport.scale : 1);
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < minDistance) return stroke;
  return { ...stroke, points: [...stroke.points, point] };
}

export function undoStroke(strokes: readonly Stroke[]): Stroke[] {
  return strokes.slice(0, -1);
}

export function nextZoom(zoom: number): number {
  return ZOOM_LEVELS.find((level) => level > zoom + 1e-6) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
}

export function previousZoom(zoom: number): number {
  return [...ZOOM_LEVELS].reverse().find((level) => level < zoom - 1e-6) ?? ZOOM_LEVELS[0];
}

/**
 * « Restaurer » repaints the source photo under the cutout: only possible when both
 * images have the same proportions (Remove.bg keeps them, a manual PNG may not).
 */
export function sourceMatchesCutout(source: Size, cutout: Size, tolerance = 0.02): boolean {
  if (source.width <= 0 || source.height <= 0 || cutout.width <= 0 || cutout.height <= 0) {
    return false;
  }
  const sourceRatio = source.width / source.height;
  const cutoutRatio = cutout.width / cutout.height;
  return Math.abs(sourceRatio - cutoutRatio) / cutoutRatio <= tolerance;
}

/** SVG path of the dark cells of a checkerboard (one draw call for the transparency backdrop). */
export function checkerboardPath(view: Size, cell: number): string {
  if (cell <= 0 || view.width <= 0 || view.height <= 0) return '';
  const parts: string[] = [];
  const columns = Math.ceil(view.width / cell);
  const rows = Math.ceil(view.height / cell);
  for (let row = 0; row < rows; row += 1) {
    for (let column = row % 2; column < columns; column += 2) {
      parts.push(`M${column * cell} ${row * cell}h${cell}v${cell}h-${cell}Z`);
    }
  }
  return parts.join('');
}
