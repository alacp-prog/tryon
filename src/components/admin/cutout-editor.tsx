import { Canvas, Picture } from '@shopify/react-native-skia';
import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import {
  exportCutout,
  loadSkImage,
  previewPicture,
  type CutoutImages,
  type ExportedCutout,
} from '@/components/admin/cutout-painter';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { ScreenState } from '@/components/ui/screen-state';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Slider } from '@/components/ui/slider';
import { Danger, Spacing } from '@/constants/theme';
import {
  BRUSH_DEFAULT,
  BRUSH_MAX,
  BRUSH_MIN,
  clampPan,
  extendStroke,
  nextZoom,
  previousZoom,
  sourceMatchesCutout,
  startStroke,
  undoStroke,
  viewportFor,
  ZOOM_LEVELS,
  type CutoutTool,
  type Point,
  type Size,
  type Stroke,
} from '@/features/cutout/cutout-edits';

interface CutoutEditorProps {
  cutoutUri: string;
  sourceUri: string;
  /** Stores the corrected PNG (same size as the cutout); throw to show an error. */
  onSave: (edited: ExportedCutout) => Promise<void>;
  /** Called after a successful save, once leaving the screen is allowed again. */
  onDone: () => void;
}

interface PanStart {
  touch: Point;
  pan: Point;
}

const TOOL_LABELS: Record<CutoutTool, string> = {
  erase: 'Gomme',
  restore: 'Restaurer',
  move: 'Déplacer',
};

const sizeOf = (image: { width(): number; height(): number }): Size => ({
  width: image.width(),
  height: image.height(),
});

const zoomLabel = (zoom: number) => `×${String(zoom).replace('.', ',')}`;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** US20 : retouche du détourage (gomme, restauration depuis la photo source, zoom). */
export function CutoutEditor({ cutoutUri, sourceUri, onSave, onDone }: CutoutEditorProps) {
  const [images, setImages] = useState<CutoutImages | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<Size | null>(null);
  const [tool, setTool] = useState<CutoutTool>('erase');
  const [brush, setBrush] = useState(BRUSH_DEFAULT);
  const [zoom, setZoom] = useState<number>(ZOOM_LEVELS[0]);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const liveStroke = useRef<Stroke | null>(null);
  const panStart = useRef<PanStart | null>(null);

  // Back button, Android back and header: confirm before dropping unsaved edits.
  const allowLeaving = usePreventRemove(strokes.length > 0 && !isLeaving, ({ repeat }) => {
    Alert.alert('Quitter sans enregistrer ?', 'Les retouches seront perdues.', [
      { text: 'Rester', style: 'cancel' },
      {
        text: 'Quitter',
        style: 'destructive',
        onPress: () => {
          setIsLeaving(true);
          repeat();
        },
      },
    ]);
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadSkImage(cutoutUri), loadSkImage(sourceUri).catch(() => null)])
      .then(([cutout, source]) => {
        if (cancelled) return;
        const usable = source && sourceMatchesCutout(sizeOf(source), sizeOf(cutout)) ? source : null;
        setImages({ cutout, source: usable });
        if (!source) setSourceNote('Photo d’origine introuvable : seule la gomme est disponible.');
        else if (!usable) {
          setSourceNote('La photo d’origine n’a pas les mêmes proportions : seule la gomme est disponible.');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(`Chargement de l’image impossible. ${messageOf(err)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [cutoutUri, sourceUri]);

  if (loadError) return <ScreenState kind="error" message={loadError} />;
  if (!images) return <ScreenState kind="loading" message="Chargement du détourage…" />;

  const imageSize = sizeOf(images.cutout);
  const viewport = view ? viewportFor(imageSize, view, zoom, pan) : null;
  const shownStrokes = current ? [...strokes, current] : strokes;
  const picture = view && viewport ? previewPicture(view, viewport, images, shownStrokes) : null;
  const toolOptions = (Object.keys(TOOL_LABELS) as CutoutTool[])
    .filter((key) => key !== 'restore' || images.source)
    .map((key) => ({ value: key, label: TOOL_LABELS[key] }));

  const touchOf = (event: GestureResponderEvent): Point => ({
    x: event.nativeEvent.locationX,
    y: event.nativeEvent.locationY,
  });

  // One finger only: a second finger (pinch) would make the stroke or the pan jump.
  const isMultiTouch = (event: GestureResponderEvent) => event.nativeEvent.touches.length > 1;

  const begin = (event: GestureResponderEvent) => {
    if (!viewport || isSaving || isMultiTouch(event)) return;
    if (tool === 'move') {
      panStart.current = { touch: { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }, pan };
      return;
    }
    const stroke = startStroke(tool, brush, touchOf(event), viewport);
    liveStroke.current = stroke;
    setCurrent(stroke);
  };

  const move = (event: GestureResponderEvent) => {
    if (!viewport || !view || isMultiTouch(event)) return;
    const start = panStart.current;
    if (start) {
      const next = {
        x: start.pan.x + event.nativeEvent.pageX - start.touch.x,
        y: start.pan.y + event.nativeEvent.pageY - start.touch.y,
      };
      setPan(clampPan(next, imageSize, view, zoom));
      return;
    }
    const stroke = liveStroke.current;
    if (!stroke) return;
    const next = extendStroke(stroke, touchOf(event), viewport);
    if (next === stroke) return;
    liveStroke.current = next;
    setCurrent(next);
  };

  const end = () => {
    panStart.current = null;
    const stroke = liveStroke.current;
    liveStroke.current = null;
    setCurrent(null);
    if (stroke) setStrokes((all) => [...all, stroke]);
  };

  // Scaling the pan keeps the area under the middle of the view in place.
  const changeZoom = (next: number) => {
    const ratio = next / zoom;
    setZoom(next);
    if (view) {
      setPan((value) => clampPan({ x: value.x * ratio, y: value.y * ratio }, imageSize, view, next));
    }
  };

  const reset = () => {
    Alert.alert('Réinitialiser ?', 'Toutes les retouches non enregistrées seront perdues.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Réinitialiser', style: 'destructive', onPress: () => setStrokes([]) },
    ]);
  };

  const save = async () => {
    setError(null);
    setIsSaving(true);
    try {
      await onSave(await exportCutout(images, strokes));
      setIsSaving(false);
      setIsLeaving(true);
      allowLeaving();
      onDone();
    } catch (err) {
      setError(messageOf(err));
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.flex}>
      <View
        style={styles.stage}
        accessible
        accessibilityLabel="Zone de retouche du détourage"
        accessibilityHint="Glissez le doigt pour gommer ou restaurer avec l’outil choisi."
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setView({ width, height });
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={begin}
        onResponderMove={move}
        onResponderRelease={end}
        onResponderTerminate={end}>
        {picture ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Canvas style={styles.flex}>
              <Picture picture={picture} />
            </Canvas>
          </View>
        ) : null}
      </View>

      <View style={styles.toolbar}>
        <SegmentedControl options={toolOptions} value={tool} onChange={setTool} />
        {sourceNote ? (
          <ThemedText type="small" themeColor="textSecondary">
            {sourceNote}
          </ThemedText>
        ) : null}

        <ThemedText type="small">Taille du pinceau : {brush} px</ThemedText>
        <Slider
          value={brush}
          min={BRUSH_MIN}
          max={BRUSH_MAX}
          step={2}
          onChange={setBrush}
          accessibilityLabel="Taille du pinceau"
          valueText={`${brush} pixels`}
        />

        <View style={styles.row}>
          <Button
            label="Zoom −"
            variant="secondary"
            onPress={() => changeZoom(previousZoom(zoom))}
            disabled={zoom <= ZOOM_LEVELS[0]}
            style={styles.flex}
          />
          <ThemedText type="smallBold" accessibilityLabel={`Zoom ${zoomLabel(zoom)}`}>
            {zoomLabel(zoom)}
          </ThemedText>
          <Button
            label="Zoom +"
            variant="secondary"
            onPress={() => changeZoom(nextZoom(zoom))}
            disabled={zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
            style={styles.flex}
          />
        </View>
        <View style={styles.row}>
          <Button
            label="Annuler"
            variant="secondary"
            onPress={() => setStrokes(undoStroke)}
            disabled={strokes.length === 0 || isSaving}
            style={styles.flex}
          />
          <Button
            label="Réinitialiser"
            variant="secondary"
            onPress={reset}
            disabled={strokes.length === 0 || isSaving}
            style={styles.flex}
          />
        </View>

        {error ? (
          <ThemedText type="small" style={{ color: Danger }} accessibilityLiveRegion="polite">
            {error}
          </ThemedText>
        ) : null}
        <Button
          label="Enregistrer la correction"
          onPress={save}
          disabled={strokes.length === 0}
          loading={isSaving}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stage: {
    flex: 1,
    minHeight: 220,
    overflow: 'hidden',
  },
  toolbar: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
