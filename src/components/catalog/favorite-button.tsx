import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';

import { Danger } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useFavorites } from '@/providers/favorites-provider';

interface FavoriteButtonProps {
  productId: string;
  productName: string;
  size?: number;
  /** Draws a round light background, for use over a photo. */
  overlay?: boolean;
  style?: ViewStyle;
}

/** US09 : cœur pour ajouter ou retirer un produit des favoris. */
export function FavoriteButton({
  productId,
  productName,
  size = 22,
  overlay = false,
  style,
}: FavoriteButtonProps) {
  const theme = useTheme();
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(productId);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={
        active ? `Retirer ${productName} des favoris` : `Ajouter ${productName} aux favoris`
      }
      hitSlop={8}
      onPress={() => toggle(productId)}
      style={({ pressed }) => [
        styles.button,
        overlay && styles.overlay,
        { opacity: pressed ? 0.6 : 1 },
        style,
      ]}>
      <Ionicons
        name={active ? 'heart' : 'heart-outline'}
        size={size}
        color={active ? Danger : overlay ? '#1C1C1E' : theme.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
});
