import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AnchorEditor, type Anchors } from '@/components/admin/anchor-editor';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { ScreenState } from '@/components/ui/screen-state';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Danger, Spacing } from '@/constants/theme';
import {
  ANCHOR_KIND_LABELS,
  ANCHOR_POINT_LABELS,
  defaultAnchorKind,
  defaultAnchors,
} from '@/features/tryon/anchor-kinds';
import { suggestAnchors, type AlphaBox } from '@/features/tryon/background-removal';
import {
  DEMO_GARMENT,
  loadDemoGarment,
  pickImageFile,
  validateTryOnFile,
  type PickedFile,
} from '@/services/admin-image-picker';
import { cutoutUnavailableReason, removeBackground } from '@/services/background-removal';
import { getProduct, saveTryOnImage } from '@/services/products';
import {
  ANCHOR_KINDS,
  anchorsSchema,
  firstIssueMessage,
  type AnchorKind,
  type Product,
} from '@/types/product';

/** PNG already in the bucket (US19 cutout or current image): saved without a new upload. */
interface StoredImage {
  uploadedUrl: string;
  /** US19 : photo d'origine du détourage, si l'image en vient. */
  sourceImageUrl: string | null;
}

const KIND_OPTIONS = ANCHOR_KINDS.map((kind) => ({ value: kind, label: ANCHOR_KIND_LABELS[kind] }));

function anchorsFor(kind: AnchorKind, alphaBox: AlphaBox | null): Anchors {
  return suggestAnchors(alphaBox, kind) ?? defaultAnchors(kind);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * US18 : import de l'image d'essayage · US19 : détourage automatique ·
 * US10 : partie du corps (épaules, hanches, tête) · US20 : accès à la correction du détourage.
 */
export default function TryOnImageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [anchorKind, setAnchorKind] = useState<AnchorKind>('shoulders');
  const [anchors, setAnchors] = useState<Anchors>(defaultAnchors('shoulders'));
  const [alphaBox, setAlphaBox] = useState<AlphaBox | null>(null);
  const [stored, setStored] = useState<StoredImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const hasInitialAnchors = useRef(false);

  // Reloaded on focus so a corrected cutout (US20) shows up when coming back.
  const load = useCallback(() => {
    if (!id) return;
    getProduct(id)
      .then((loaded) => {
        setProduct(loaded);
        setLoadError(null);
        if (hasInitialAnchors.current) return;
        hasInitialAnchors.current = true;
        const kind = loaded.tryOnImage?.anchorKind ?? defaultAnchorKind(loaded.category);
        setAnchorKind(kind);
        setAnchors(
          loaded.tryOnImage
            ? {
                leftShoulder: loaded.tryOnImage.leftShoulder,
                rightShoulder: loaded.tryOnImage.rightShoulder,
              }
            : defaultAnchors(kind)
        );
      })
      .catch((err: unknown) => {
        // A failed refresh keeps the screen (and any edit in progress) visible.
        if (hasInitialAnchors.current) setError(messageOf(err));
        else setLoadError(messageOf(err));
      });
  }, [id]);

  useFocusEffect(load);

  /** US10 : changing the body part re-proposes points for it. */
  const changeKind = (kind: AnchorKind) => {
    setAnchorKind(kind);
    setAnchors(anchorsFor(kind, alphaBox));
  };

  const choose = async () => {
    setError(null);
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      const problem = validateTryOnFile(picked);
      if (problem) {
        setError(problem);
        return;
      }
      setFile(picked);
      setStored(null);
      setAlphaBox(null);
      setAnchors(defaultAnchors(anchorKind));
    } catch (err) {
      setError(messageOf(err));
    }
  };

  /** US19 : photo du vêtement → détourage sur le téléphone → éditeur d'ancres. */
  const chooseAndRemoveBackground = async () => {
    if (!id) return;
    // Checked before the picker: no photo to choose for nothing.
    const unavailable = cutoutUnavailableReason();
    setError(unavailable);
    if (unavailable) return;
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      setIsRemoving(true);
      const result = await removeBackground(id, picked);
      const problem = validateTryOnFile(result.file);
      if (problem) {
        setError(problem);
        return;
      }
      setFile(result.file);
      setStored({ uploadedUrl: result.uploadedUrl, sourceImageUrl: result.sourceImageUrl });
      setAlphaBox(result.alphaBox);
      setAnchors(anchorsFor(anchorKind, result.alphaBox));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsRemoving(false);
    }
  };

  /** US10 : re-place the points (or change the body part) of the current image. */
  const editCurrentImage = () => {
    const current = product?.tryOnImage;
    if (!current) return;
    setError(null);
    setFile({
      uri: current.imageUrl,
      mimeType: 'image/png',
      width: current.imageWidth,
      height: current.imageHeight,
      fileSize: null,
    });
    setStored({ uploadedUrl: current.imageUrl, sourceImageUrl: current.sourceImageUrl });
    setAlphaBox(null);
  };

  const applyDemoGarment = async () => {
    setError(null);
    try {
      setFile(await loadDemoGarment());
      setStored(null);
      setAlphaBox(null);
      setAnchorKind('shoulders');
      setAnchors(DEMO_GARMENT.anchors);
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const save = async () => {
    if (!file || !id) return;
    const parsed = anchorsSchema.safeParse(anchors);
    if (!parsed.success) {
      setError(firstIssueMessage(parsed.error));
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      await saveTryOnImage({
        productId: id,
        localUri: file.uri,
        width: file.width,
        height: file.height,
        anchorKind,
        ...parsed.data,
        sourceImageUrl: stored?.sourceImageUrl ?? null,
        uploadedUrl: stored?.uploadedUrl ?? null,
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'L’enregistrement a échoué.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loadError) return <ScreenState kind="error" message={loadError} />;
  if (!product) return <ScreenState kind="loading" message="Chargement du produit…" />;

  const pointLabels = ANCHOR_POINT_LABELS[anchorKind];

  return (
    <ThemedView style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="smallBold">{product.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Importez l’article seul, vu de face, en PNG à fond transparent (min. 300×300 px, 5 Mo
          max), ou photographiez-le sur un fond uni : le fond sera retiré automatiquement. Placez
          ensuite les deux points pour qu’il s’ajuste au corps du client.
        </ThemedText>

        <ThemedText type="smallBold">Partie du corps</ThemedText>
        <SegmentedControl options={KIND_OPTIONS} value={anchorKind} onChange={changeKind} />
        <ThemedText type="small" themeColor="textSecondary">
          Points à placer : {pointLabels.left.toLowerCase()} et {pointLabels.right.toLowerCase()}.
        </ThemedText>

        {product.tryOnImage && !file ? (
          <>
            <ThemedText type="small">
              Une image d’essayage existe déjà. Modifiez ses points ou importez-en une nouvelle
              pour la remplacer.
            </ThemedText>
            <Button
              label="Modifier les points de l’image actuelle"
              variant="secondary"
              onPress={editCurrentImage}
            />
            <Button
              label="Corriger le détourage"
              variant="secondary"
              onPress={() =>
                router.push({ pathname: '/admin/products/[id]/cutout', params: { id: product.id } })
              }
              disabled={!product.tryOnImage.sourceImageUrl}
            />
            {product.tryOnImage.sourceImageUrl ? null : (
              <ThemedText type="small" themeColor="textSecondary">
                Correction possible uniquement pour une image issue du détourage automatique.
              </ThemedText>
            )}
          </>
        ) : null}

        <Button
          label="Photo du vêtement (détourage automatique)"
          onPress={chooseAndRemoveBackground}
          loading={isRemoving}
          disabled={isSaving}
        />
        {isRemoving ? (
          <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
            Détourage en cours sur le téléphone, cela prend quelques secondes (la première
            fois, le modèle gratuit est téléchargé par les services Google Play)…
          </ThemedText>
        ) : null}
        <Button
          label={file ? 'Changer l’image (PNG)' : 'Importer un PNG déjà détouré'}
          variant="secondary"
          onPress={choose}
          disabled={isRemoving}
        />
        {__DEV__ ? (
          <Button label="Utiliser le t-shirt de démo" variant="secondary" onPress={applyDemoGarment} />
        ) : null}

        {file ? (
          <AnchorEditor
            key={`${file.uri}-${anchorKind}`}
            imageUri={file.uri}
            imageSize={{ width: file.width, height: file.height }}
            anchors={anchors}
            onChange={setAnchors}
            kind={anchorKind}
          />
        ) : null}

        {error ? (
          <ThemedText type="small" style={{ color: Danger }} accessibilityLiveRegion="polite">
            {error}
          </ThemedText>
        ) : null}

        <Button
          label="Enregistrer l’image d’essayage"
          onPress={save}
          disabled={!file || isRemoving}
          loading={isSaving}
        />
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six * 2,
  },
});
