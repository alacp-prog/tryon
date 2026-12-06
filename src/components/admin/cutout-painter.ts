/**
 * US20 : dessin Skia du détourage corrigé, partagé par l'aperçu à l'écran et l'export PNG.
 * Ne l'importer que si Skia est présent dans le build (voir isNativeModuleAvailable('skia')).
 */
import {
  BlendMode,
  ClipOp,
  createPicture,
  FilterMode,
  ImageFormat,
  MipmapMode,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkCanvas,
  type SkImage,
  type SkPath,
  type SkPicture,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';

import { checkerboardPath, type Size, type Stroke, type Viewport } from '@/features/cutout/cutout-edits';

export interface CutoutImages {
  cutout: SkImage;
  /** Photo d'origine, redessinée par l'outil « Restaurer » ; null si ses proportions diffèrent. */
  source: SkImage | null;
}

export interface ExportedCutout {
  uri: string;
  width: number;
  height: number;
}

const CHECKER_CELL = 12;
const CHECKER_LIGHT = '#FFFFFF';
const CHECKER_DARK = '#D9DADE';

/** The checkerboard only depends on the view size: parsed once, not on every finger move. */
let checkerCache: { key: string; path: SkPath | null } | null = null;

function checkerFor(view: Size): SkPath | null {
  const key = `${view.width}x${view.height}`;
  if (checkerCache?.key !== key) {
    checkerCache = { key, path: Skia.Path.MakeFromSVGString(checkerboardPath(view, CHECKER_CELL)) };
  }
  return checkerCache.path;
}

export async function loadSkImage(uri: string): Promise<SkImage> {
  const data = await Skia.Data.fromURI(uri);
  const image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) throw new Error('Image illisible.');
  return image;
}

function strokePath(stroke: Stroke): SkPath {
  const builder = Skia.PathBuilder.Make();
  const [first, ...rest] = stroke.points;
  builder.moveTo(first.x, first.y);
  // A single tap still draws a round dot: zero-length line with a round cap.
  if (rest.length === 0) builder.lineTo(first.x, first.y);
  rest.forEach((point) => builder.lineTo(point.x, point.y));
  return builder.detach();
}

function eraseStroke(canvas: SkCanvas, stroke: Stroke) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(stroke.width);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  paint.setColor(Skia.Color('black'));
  paint.setBlendMode(BlendMode.DstOut);
  canvas.drawPath(strokePath(stroke), paint);
}

/** Redraws the source photo (scaled to the cutout size) through the brush outline. */
function restoreStroke(canvas: SkCanvas, stroke: Stroke, source: SkImage, size: Size) {
  const outline = Skia.Path.Stroke(strokePath(stroke), {
    width: stroke.width,
    cap: StrokeCap.Round,
    join: StrokeJoin.Round,
  });
  if (!outline) return;
  canvas.save();
  canvas.clipPath(outline, ClipOp.Intersect, true);
  drawSmooth(canvas, source, size);
  canvas.restore();
}

/** Linear + mipmap sampling: the default (nearest) bakes jaggies into scaled photos. */
function drawSmooth(canvas: SkCanvas, image: SkImage, size: Size) {
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect(0, 0, size.width, size.height),
    FilterMode.Linear,
    MipmapMode.Linear,
    null
  );
}

/** Cutout + strokes in image pixels, inside a layer so « Gomme » only clears the garment. */
export function paintCutout(canvas: SkCanvas, images: CutoutImages, strokes: readonly Stroke[]) {
  const size = { width: images.cutout.width(), height: images.cutout.height() };
  canvas.saveLayer();
  drawSmooth(canvas, images.cutout, size);
  strokes.forEach((stroke) => {
    if (stroke.points.length === 0) return;
    if (stroke.tool === 'erase') eraseStroke(canvas, stroke);
    else if (images.source) restoreStroke(canvas, stroke, images.source, size);
  });
  canvas.restore();
}

/** On-screen preview: checkerboard backdrop, then the edited cutout zoomed and panned. */
export function previewPicture(
  view: Size,
  viewport: Viewport,
  images: CutoutImages,
  strokes: readonly Stroke[]
): SkPicture {
  return createPicture((canvas) => {
    canvas.clear(Skia.Color(CHECKER_LIGHT));
    const checker = checkerFor(view);
    if (checker) {
      const paint = Skia.Paint();
      paint.setColor(Skia.Color(CHECKER_DARK));
      canvas.drawPath(checker, paint);
    }
    canvas.save();
    canvas.translate(viewport.offsetX, viewport.offsetY);
    canvas.scale(viewport.scale, viewport.scale);
    paintCutout(canvas, images, strokes);
    canvas.restore();
  }, view);
}

/** Renders the edits at the cutout's original size and writes a transparent PNG to the cache. */
export async function exportCutout(
  images: CutoutImages,
  strokes: readonly Stroke[]
): Promise<ExportedCutout> {
  const width = images.cutout.width();
  const height = images.cutout.height();
  const surface = Skia.Surface.Make(width, height);
  if (!surface) throw new Error('Mémoire insuffisante pour préparer l’image.');
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color('transparent'));
  paintCutout(canvas, images, strokes);
  surface.flush();
  // Typed as Uint8Array, but the native side returns null when encoding fails.
  const bytes: Uint8Array | null = surface.makeImageSnapshot().encodeToBytes(ImageFormat.PNG, 100);
  if (!bytes?.length) throw new Error('L’encodage PNG a échoué.');

  const file = new File(Paths.cache, `tryon-cutout-edited-${Date.now()}.png`);
  file.create({ overwrite: true });
  await file.write(bytes);
  return { uri: file.uri, width, height };
}
