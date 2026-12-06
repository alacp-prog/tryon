import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { FavoriteButton } from '@/components/catalog/favorite-button';
import { ThemedText } from '@/components/themed-text';
import { Accent, Danger, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPrice } from '@/services/product-mapper';
import {
  availableColors,
  availableSizes,
  CATEGORY_LABELS,
  colorHex,
  totalStock,
  type Product,
} from '@/types/product';

interface ProductCardProps {
  product: Product;
  /** US04 : ouvre la fiche produit. */
  onOpen: (product: Product) => void;
}

export function ProductCard({ product, onOpen }: ProductCardProps) {
  const theme = useTheme();
  const canTryOn = product.tryOnImage !== null;
  const stock = totalStock(product);
  const isSoldOut = stock === 0;
  const colors = availableColors(product);
  const sizes = availableSizes(product);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${formatPrice(product.price)}${canTryOn ? ', essayable' : ''}${isSoldOut ? ', rupture de stock' : ''}`}
      accessibilityHint="Ouvre la fiche du produit"
      onPress={() => onOpen(product)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={styles.imageWrapper}>
        <Image
          source={product.imageUrl ? { uri: product.imageUrl } : undefined}
          contentFit="cover"
          transition={150}
          style={styles.image}
        />
        {canTryOn ? (
          <View style={styles.badge}>
            <ThemedText type="smallBold" style={styles.badgeText}>
              Essayable
            </ThemedText>
          </View>
        ) : null}
        <FavoriteButton
          productId={product.id}
          productName={product.name}
          overlay
          size={18}
          style={styles.favorite}
        />
        {isSoldOut ? (
          <View style={[styles.badge, styles.soldOut]}>
            <ThemedText type="smallBold" style={styles.badgeText}>
              Rupture de stock
            </ThemedText>
          </View>
        ) : null}
      </View>
      <View style={styles.info}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {product.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {CATEGORY_LABELS[product.category]}
        </ThemedText>
        <ThemedText type="smallBold">{formatPrice(product.price)}</ThemedText>
        {colors.length ? (
          <View style={styles.swatches} accessibilityLabel={`Couleurs : ${colors.join(', ')}`}>
            {colors.slice(0, 6).map((color) => (
              <View
                key={color}
                style={[
                  styles.swatch,
                  {
                    backgroundColor: colorHex(color) ?? theme.backgroundSelected,
                    borderColor: theme.textSecondary,
                  },
                ]}
              />
            ))}
          </View>
        ) : null}
        {sizes.length ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            Tailles : {sizes.join(' · ')}
          </ThemedText>
        ) : null}
        <ThemedText type="small" style={{ color: Accent }}>
          {canTryOn ? 'Voir la fiche et essayer ›' : 'Voir la fiche ›'}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  imageWrapper: {
    aspectRatio: 3 / 4,
  },
  image: {
    flex: 1,
  },
  badge: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
    backgroundColor: Accent,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
  },
  favorite: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
  },
  soldOut: {
    top: undefined,
    bottom: Spacing.two,
    backgroundColor: Danger,
  },
  swatches: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeText: {
    color: '#FFFFFF',
  },
  info: {
    padding: Spacing.two,
    gap: Spacing.half,
  },
});
