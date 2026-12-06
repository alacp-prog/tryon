import { Image } from 'expo-image';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent, Spacing } from '@/constants/theme';
import { indexOfProduct } from '@/features/tryon/garment-strip';
import { useTheme } from '@/hooks/use-theme';
import type { Product } from '@/types/product';

const THUMB_SIZE = 64;
const ITEM_GAP = Spacing.two;
const ITEM_WIDTH = THUMB_SIZE + 8;

interface GarmentStripProps {
  products: Product[];
  currentId: string;
  isLoading: boolean;
  error: string | null;
  onSelect: (product: Product) => void;
}

/** US08 : bande de vêtements pour changer d'article sans quitter l'essayage. */
export function GarmentStrip({ products, currentId, isLoading, error, onSelect }: GarmentStripProps) {
  const theme = useTheme();

  if (isLoading && products.length <= 1) {
    return (
      <View style={styles.placeholder}>
        <ActivityIndicator />
      </View>
    );
  }
  if (error) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        {error}
      </ThemedText>
    );
  }
  if (products.length <= 1) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
        Aucun autre vêtement essayable pour l’instant.
      </ThemedText>
    );
  }

  return (
    <FlatList
      horizontal
      data={products}
      keyExtractor={(item) => item.id}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.list}
      initialScrollIndex={indexOfProduct(products, currentId)}
      getItemLayout={(_, index) => ({
        length: ITEM_WIDTH + ITEM_GAP,
        offset: (ITEM_WIDTH + ITEM_GAP) * index,
        index,
      })}
      accessibilityLabel="Autres vêtements à essayer"
      renderItem={({ item }) => {
        const selected = item.id === currentId;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={selected ? `${item.name}, porté actuellement` : `Essayer ${item.name}`}
            onPress={() => onSelect(item)}
            style={({ pressed }) => [styles.item, { opacity: pressed ? 0.7 : 1 }]}>
            <View
              style={[
                styles.thumb,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: selected ? Accent : 'transparent',
                },
              ]}>
              <Image
                source={{ uri: item.tryOnImage?.imageUrl ?? item.imageUrl ?? undefined }}
                contentFit="contain"
                cachePolicy="memory-disk"
                style={styles.image}
              />
            </View>
            <ThemedText
              type="small"
              numberOfLines={1}
              themeColor={selected ? 'text' : 'textSecondary'}
              style={styles.name}>
              {item.name}
            </ThemedText>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    gap: ITEM_GAP,
  },
  item: {
    width: ITEM_WIDTH,
    alignItems: 'center',
    gap: Spacing.half,
  },
  thumb: {
    width: ITEM_WIDTH,
    height: THUMB_SIZE,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    padding: Spacing.one,
  },
  image: {
    flex: 1,
  },
  name: {
    fontSize: 12,
    lineHeight: 16,
  },
  placeholder: {
    height: THUMB_SIZE + 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: {
    textAlign: 'center',
  },
});
