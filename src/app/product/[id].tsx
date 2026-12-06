import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FavoriteButton } from '@/components/catalog/favorite-button';
import { VariantPicker } from '@/components/catalog/variant-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { ScreenState } from '@/components/ui/screen-state';
import { Accent, Danger, MaxContentWidth, Spacing, Success, Warning } from '@/constants/theme';
import { productStockStatus, type StockTone } from '@/features/catalog/product-stock';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice } from '@/services/product-mapper';
import { getProduct, isProductNotFoundError } from '@/services/products';
import { CATEGORY_LABELS, type Product } from '@/types/product';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; product: Product }
  | { kind: 'notFound' }
  | { kind: 'error'; message: string };

const TONE_COLORS: Record<Exclude<StockTone, 'neutral'>, string> = {
  ok: Success,
  low: Warning,
  out: Danger,
};

/** US04 : fiche détaillée d'un produit du catalogue. */
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let isActive = true;
    getProduct(id)
      .then((product) => isActive && setState({ kind: 'ready', product }))
      .catch((error: unknown) => {
        if (!isActive) return;
        setState(
          isProductNotFoundError(error)
            ? { kind: 'notFound' }
            : { kind: 'error', message: error instanceof Error ? error.message : String(error) }
        );
      });
    return () => {
      isActive = false;
    };
  }, [id, attempt]);

  const retry = () => {
    setState({ kind: 'loading' });
    setAttempt((value) => value + 1);
  };

  const renderBody = () => {
    if (!id || state.kind === 'notFound') {
      return (
        <ScreenState
          kind="empty"
          message="Ce produit est introuvable ou n’est plus proposé."
          actionLabel="Retour au catalogue"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      );
    }
    if (state.kind === 'loading') {
      return <ScreenState kind="loading" message="Chargement du produit…" />;
    }
    if (state.kind === 'error') {
      return (
        <ScreenState kind="error" message={state.message} actionLabel="Réessayer" onAction={retry} />
      );
    }
    return <ProductDetails product={state.product} />;
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{ title: state.kind === 'ready' ? state.product.name : 'Fiche produit' }}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
        {renderBody()}
      </SafeAreaView>
    </ThemedView>
  );
}

function ProductDetails({ product }: { product: Product }) {
  const theme = useTheme();
  const canTryOn = product.tryOnImage !== null;
  const stock = productStockStatus(product);
  const stockColor = stock.tone === 'neutral' ? theme.textSecondary : TONE_COLORS[stock.tone];

  const openTryOn = () => {
    router.push({ pathname: '/tryon/[productId]', params: { productId: product.id } });
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.imageWrapper, { backgroundColor: theme.backgroundElement }]}>
          <Image
            source={product.imageUrl ? { uri: product.imageUrl } : undefined}
            contentFit="cover"
            transition={150}
            style={styles.image}
            accessibilityLabel={`Photo de ${product.name}`}
          />
          {canTryOn ? (
            <View style={styles.badge}>
              <ThemedText type="smallBold" style={styles.badgeText}>
                Essayable
              </ThemedText>
            </View>
          ) : null}
        </View>

        <View style={styles.titleRow}>
          <ThemedText style={styles.name} accessibilityRole="header">
            {product.name}
          </ThemedText>
          <FavoriteButton productId={product.id} productName={product.name} size={26} />
        </View>
        <ThemedText style={styles.price}>{formatPrice(product.price)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {CATEGORY_LABELS[product.category]}
        </ThemedText>
        <ThemedText
          type="smallBold"
          style={{ color: stockColor }}
          accessibilityLabel={`Disponibilité : ${stock.label}`}>
          {stock.label}
        </ThemedText>

        <VariantPicker product={product} />

        <ThemedText type="smallBold" style={styles.sectionTitle}>
          Description
        </ThemedText>
        <ThemedText themeColor={product.description ? 'text' : 'textSecondary'}>
          {product.description || 'Aucune description pour ce produit.'}
        </ThemedText>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.backgroundSelected }]}>
        {canTryOn ? (
          <Button label="Essayer" onPress={openTryOn} />
        ) : (
          <ThemedText type="small" themeColor="textSecondary" style={styles.footerNote}>
            Essayage virtuel bientôt disponible pour ce vêtement.
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    maxWidth: MaxContentWidth,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.two,
    paddingBottom: Spacing.five,
  },
  imageWrapper: {
    aspectRatio: 3 / 4,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  image: {
    flex: 1,
  },
  badge: {
    position: 'absolute',
    top: Spacing.three,
    left: Spacing.three,
    backgroundColor: Accent,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
  },
  badgeText: {
    color: '#FFFFFF',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 700,
  },
  price: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 700,
  },
  sectionTitle: {
    marginTop: Spacing.two,
  },
  footer: {
    padding: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerNote: {
    textAlign: 'center',
  },
});
