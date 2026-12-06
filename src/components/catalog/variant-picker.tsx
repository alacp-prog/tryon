import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chip } from '@/components/ui/chip';
import { Accent, Danger, Spacing, Success, Warning } from '@/constants/theme';
import {
  availabilityLabel,
  availabilityTone,
  colorsOf,
  defaultSelection,
  findVariant,
  sizeLabel,
  sizesForColor,
  type VariantSelection,
} from '@/features/catalog/variant-selection';
import { useTheme } from '@/hooks/use-theme';
import { colorHex, type Product } from '@/types/product';

const TONE_COLORS = { ok: Success, low: Warning, out: Danger } as const;
const SWATCH_SIZE = 36;

interface VariantPickerProps {
  product: Product;
}

/** US05 : le client choisit une couleur et une taille et voit la disponibilité. */
export function VariantPicker({ product }: VariantPickerProps) {
  const theme = useTheme();
  const [selection, setSelection] = useState<VariantSelection>(() => defaultSelection(product));

  if (product.variants.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Les couleurs et tailles de ce modèle ne sont pas encore renseignées. Renseignez-vous en
        boutique.
      </ThemedText>
    );
  }

  const colors = colorsOf(product);
  const sizes = sizesForColor(product, selection.color);
  const variant = findVariant(product, selection.color, selection.size);
  const tone = availabilityTone(variant);

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold">
        Couleur{selection.color ? ` : ${selection.color}` : ''}
      </ThemedText>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Couleurs">
        {colors.map((color) => {
          const hex = colorHex(color);
          const selected = selection.color === color;
          const inStock = sizesForColor(product, color).some((option) => option.available);
          const label = `${color}${inStock ? '' : ', épuisé'}`;
          if (!hex) {
            return (
              <Chip
                key={color}
                label={color}
                selected={selected}
                unavailable={!inStock}
                accessibilityLabel={label}
                onPress={() => setSelection((current) => ({ ...current, color }))}
              />
            );
          }
          return (
            <Pressable
              key={color}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
              hitSlop={4}
              onPress={() => setSelection((current) => ({ ...current, color }))}
              style={[
                styles.swatchRing,
                { borderColor: selected ? Accent : 'transparent', opacity: inStock ? 1 : 0.45 },
              ]}>
              <View
                style={[styles.swatch, { backgroundColor: hex, borderColor: theme.textSecondary }]}
              />
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="smallBold">Taille</ThemedText>
      <View style={styles.row}>
        {sizes.map((option) => (
          <Chip
            key={option.size}
            label={sizeLabel(option.size)}
            selected={selection.size === option.size}
            unavailable={!option.available}
            onPress={() => setSelection((current) => ({ ...current, size: option.size }))}
          />
        ))}
      </View>

      <ThemedText
        type="smallBold"
        accessibilityLiveRegion="polite"
        style={{ color: selection.size ? TONE_COLORS[tone] : theme.textSecondary }}>
        {selection.color && selection.size
          ? `${selection.color} · ${sizeLabel(selection.size)} : ${availabilityLabel(variant)}`
          : 'Choisissez une couleur et une taille.'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  swatchRing: {
    width: SWATCH_SIZE + 8,
    height: SWATCH_SIZE + 8,
    borderRadius: (SWATCH_SIZE + 8) / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: SWATCH_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
