import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import type { ExportedCutout } from '@/components/admin/cutout-painter';
import { ThemedView } from '@/components/themed-view';
import { ScreenState } from '@/components/ui/screen-state';
import { isNativeModuleAvailable, OUTDATED_BUILD_MESSAGE } from '@/lib/native-modules';
import { getProduct, saveTryOnImage } from '@/services/products';
import type { Product } from '@/types/product';

const canEdit = Platform.OS !== 'web' && isNativeModuleAvailable('skia');

// Skia loads its native module at import time: only require the editor when it is present.
/* eslint-disable @typescript-eslint/no-require-imports */
const { CutoutEditor } = canEdit
  ? (require('@/components/admin/cutout-editor') as typeof import('@/components/admin/cutout-editor'))
  : { CutoutEditor: null };
/* eslint-enable @typescript-eslint/no-require-imports */

const UNAVAILABLE_MESSAGE =
  Platform.OS === 'web'
    ? 'La correction du détourage n’est disponible que dans l’application mobile.'
    : OUTDATED_BUILD_MESSAGE;

const NO_SOURCE_MESSAGE =
  'Cette image n’a pas de photo d’origine : la correction n’est possible qu’après un détourage automatique.';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** US20 : corriger une image mal détourée. */
export default function CutoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !CutoutEditor) return;
    getProduct(id)
      .then(setProduct)
      .catch((err: unknown) => setLoadError(messageOf(err)));
  }, [id]);

  if (!CutoutEditor) return <ScreenState kind="error" message={UNAVAILABLE_MESSAGE} />;
  if (loadError) return <ScreenState kind="error" message={loadError} />;
  if (!product) return <ScreenState kind="loading" message="Chargement du produit…" />;

  const image = product.tryOnImage;
  const sourceUri = image?.sourceImageUrl;
  if (!image || !sourceUri) return <ScreenState kind="error" message={NO_SOURCE_MESSAGE} />;

  // Same size as before, so the normalized anchors and the body part stay valid.
  const save = async (edited: ExportedCutout) => {
    await saveTryOnImage({
      productId: product.id,
      localUri: edited.uri,
      width: edited.width,
      height: edited.height,
      anchorKind: image.anchorKind,
      leftShoulder: image.leftShoulder,
      rightShoulder: image.rightShoulder,
      sourceImageUrl: sourceUri,
    });
  };

  return (
    <ThemedView style={styles.flex}>
      <CutoutEditor
        cutoutUri={image.imageUrl}
        sourceUri={sourceUri}
        onSave={save}
        onDone={() => router.back()}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
