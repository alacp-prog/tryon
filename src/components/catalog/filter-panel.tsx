import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { FormField } from '@/components/ui/form-field';
import { Danger, Spacing } from '@/constants/theme';
import {
  DEFAULT_FILTERS,
  parsePriceInput,
  priceRangeError,
  type CatalogFilters,
} from '@/features/catalog/filters';
import { useTheme } from '@/hooks/use-theme';
import {
  CATEGORY_LABELS,
  PRESET_COLORS,
  PRODUCT_CATEGORIES,
  PRODUCT_SIZES,
} from '@/types/product';

interface FilterPanelProps {
  filters: CatalogFilters;
  onApply: (filters: CatalogFilters) => void;
}

function toggle<T>(current: T | null, value: T): T | null {
  return current === value ? null : value;
}

/** US03 : le client filtre les produits par catégorie, couleur, taille et prix. */
export function FilterPanel({ filters, onApply }: FilterPanelProps) {
  const theme = useTheme();
  const [draft, setDraft] = useState<CatalogFilters>(filters);
  const [minPrice, setMinPrice] = useState(filters.minPrice?.toString() ?? '');
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice?.toString() ?? '');
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    const next: CatalogFilters = {
      ...draft,
      query: filters.query,
      minPrice: parsePriceInput(minPrice),
      maxPrice: parsePriceInput(maxPrice),
    };
    const problem = priceRangeError(next);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    onApply(next);
  };

  const reset = () => {
    setDraft({ ...DEFAULT_FILTERS, query: filters.query });
    setMinPrice('');
    setMaxPrice('');
    setError(null);
    onApply({ ...DEFAULT_FILTERS, query: filters.query });
  };

  return (
    <View style={[styles.panel, { borderColor: theme.backgroundSelected }]}>
      <ThemedText type="smallBold">Catégorie</ThemedText>
      <View style={styles.chips}>
        {PRODUCT_CATEGORIES.map((value) => (
          <Chip
            key={value}
            label={CATEGORY_LABELS[value]}
            selected={draft.category === value}
            onPress={() => setDraft((d) => ({ ...d, category: toggle(d.category, value) }))}
          />
        ))}
      </View>

      <ThemedText type="smallBold">Couleur</ThemedText>
      <View style={styles.chips}>
        {PRESET_COLORS.map((color) => (
          <Chip
            key={color.name}
            label={color.name}
            swatch={color.hex}
            selected={draft.color === color.name}
            onPress={() => setDraft((d) => ({ ...d, color: toggle(d.color, color.name) }))}
          />
        ))}
      </View>

      <ThemedText type="smallBold">Taille</ThemedText>
      <View style={styles.chips}>
        {PRODUCT_SIZES.map((size) => (
          <Chip
            key={size}
            label={size === 'TU' ? 'Taille unique' : size}
            selected={draft.size === size}
            onPress={() => setDraft((d) => ({ ...d, size: toggle(d.size, size) }))}
          />
        ))}
      </View>

      <View style={styles.prices}>
        <View style={styles.price}>
          <FormField
            label="Prix min (TND)"
            value={minPrice}
            onChangeText={setMinPrice}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
        <View style={styles.price}>
          <FormField
            label="Prix max (TND)"
            value={maxPrice}
            onChangeText={setMaxPrice}
            keyboardType="decimal-pad"
            placeholder="∞"
          />
        </View>
      </View>

      {error ? (
        <ThemedText type="small" style={{ color: Danger }} accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}

      <View style={styles.actions}>
        <Button label="Réinitialiser" variant="secondary" onPress={reset} style={styles.action} />
        <Button label="Appliquer" onPress={apply} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginBottom: Spacing.one,
  },
  prices: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  price: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  action: {
    flex: 1,
  },
});
