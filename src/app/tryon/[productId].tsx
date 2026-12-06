import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { GarmentStrip } from '@/components/tryon/garment-strip';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { ScreenState } from '@/components/ui/screen-state';
import { Spacing } from '@/constants/theme';
import { stripProducts, tryOnImageUrls } from '@/features/tryon/garment-strip';
import { isNativeModuleAvailable, OUTDATED_BUILD_MESSAGE } from '@/lib/native-modules';
import { getProduct, listTryOnProducts } from '@/services/products';
import { logTryOnEvent } from '@/services/tryon-events';
import {
  CATEGORY_LABELS,
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
} from '@/types/product';

type Mode = 'live' | 'photo';

interface StripState {
  products: Product[];
  isLoading: boolean;
  error: string | null;
}

const canTryOn = isNativeModuleAvailable('pose') && isNativeModuleAvailable('imagePicker');

// The camera components load native views at import time: only require them when present.
/* eslint-disable @typescript-eslint/no-require-imports */
const { LiveTryOn } = canTryOn
  ? (require('@/components/tryon/live-tryon') as typeof import('@/components/tryon/live-tryon'))
  : { LiveTryOn: null };
const { PhotoTryOn } = canTryOn
  ? (require('@/components/tryon/photo-tryon') as typeof import('@/components/tryon/photo-tryon'))
  : { PhotoTryOn: null };
/* eslint-enable @typescript-eslint/no-require-imports */

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * US06 + US07 : essayage en direct ou sur photo · US08 : changer de vêtement ·
 * US10 : autres catégories (bas, accessoires) via les chips au-dessus de la bande.
 */
export default function TryOnScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('live');
  const [strip, setStrip] = useState<StripState>({ products: [], isLoading: true, error: null });
  const [stripCategory, setStripCategory] = useState<ProductCategory | null>(null);
  // Id of the garment on screen: a param change coming from the strip needs no reload.
  const shownId = useRef<string | null>(null);

  useEffect(() => {
    if (!productId || productId === shownId.current) return;
    let isMounted = true;
    getProduct(productId)
      .then((loaded) => {
        if (!isMounted) return;
        shownId.current = loaded.id;
        setProduct(loaded);
      })
      .catch((err: unknown) => isMounted && setError(messageOf(err)));
    return () => {
      isMounted = false;
    };
  }, [productId]);

  useEffect(() => {
    if (!canTryOn) return;
    let isMounted = true;
    listTryOnProducts(stripCategory ?? undefined)
      .then((products) => {
        if (!isMounted) return;
        setStrip({ products, isLoading: false, error: null });
        // Download every garment PNG now so switching is instant.
        Image.prefetch(tryOnImageUrls(products), 'memory-disk').catch(() => undefined);
      })
      .catch((err: unknown) => {
        if (isMounted) setStrip({ products: [], isLoading: false, error: messageOf(err) });
      });
    return () => {
      isMounted = false;
    };
  }, [stripCategory]);

  const selectCategory = (category: ProductCategory | null) => {
    if (category === stripCategory) return;
    setStrip((current) => ({ ...current, isLoading: true, error: null }));
    setStripCategory(category);
  };

  /** Swaps the garment in place: the camera keeps running and the photo stays loaded. */
  const selectGarment = (next: Product) => {
    if (next.id === shownId.current) return;
    shownId.current = next.id;
    setProduct(next);
    router.setParams({ productId: next.id });
  };

  const renderStage = (current: Product) => {
    if (!LiveTryOn || !PhotoTryOn) return null;
    if (!current.tryOnImage) {
      return <ScreenState kind="empty" message="Ce vêtement n’est pas encore essayable." />;
    }
    // US17 : fire-and-forget, never blocks the try-on.
    return mode === 'live' ? (
      <LiveTryOn garment={current.tryOnImage} onTried={logTryOnEvent} />
    ) : (
      <PhotoTryOn garment={current.tryOnImage} onTried={logTryOnEvent} />
    );
  };

  const renderBody = () => {
    if (!LiveTryOn || !PhotoTryOn) {
      const message =
        Platform.OS === 'web'
          ? 'L’essayage virtuel est disponible uniquement dans l’application mobile.'
          : OUTDATED_BUILD_MESSAGE;
      return <ScreenState kind="error" message={message} />;
    }
    if (error && !product) return <ScreenState kind="error" message={error} />;
    if (!product) return <ScreenState kind="loading" message="Chargement du vêtement…" />;
    return (
      <View style={styles.body}>
        <View style={styles.modes}>
          <Button
            label="En direct"
            variant={mode === 'live' ? 'primary' : 'secondary'}
            onPress={() => setMode('live')}
            style={styles.mode}
          />
          <Button
            label="Sur une photo"
            variant={mode === 'photo' ? 'primary' : 'secondary'}
            onPress={() => setMode('photo')}
            style={styles.mode}
          />
        </View>
        <View style={styles.stage}>{renderStage(product)}</View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categories}
          accessibilityLabel="Catégories de vêtements à essayer">
          <Chip
            label="Tous"
            selected={stripCategory === null}
            onPress={() => selectCategory(null)}
          />
          {PRODUCT_CATEGORIES.map((category) => (
            <Chip
              key={category}
              label={CATEGORY_LABELS[category]}
              selected={stripCategory === category}
              onPress={() => selectCategory(category)}
            />
          ))}
        </ScrollView>
        <GarmentStrip
          products={stripProducts(strip.products, product)}
          currentId={product.id}
          isLoading={strip.isLoading}
          error={strip.error}
          onSelect={selectGarment}
        />
      </View>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: product?.name ?? 'Essayage virtuel' }} />
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        {renderBody()}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  modes: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  mode: {
    flex: 1,
  },
  stage: {
    flex: 1,
  },
  categories: {
    gap: Spacing.two,
  },
});
