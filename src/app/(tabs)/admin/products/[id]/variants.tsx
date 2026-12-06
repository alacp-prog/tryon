import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { FormField } from '@/components/ui/form-field';
import { ScreenState } from '@/components/ui/screen-state';
import { Danger, Spacing, Success } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sortVariants } from '@/services/product-mapper';
import { addVariant, deleteVariant, getProduct, updateVariantStock } from '@/services/products';
import {
  colorHex,
  firstIssueMessage,
  LOW_STOCK_THRESHOLD,
  PRESET_COLORS,
  PRODUCT_SIZES,
  stockSchema,
  variantFormSchema,
  type Product,
  type ProductSize,
  type ProductVariant,
} from '@/types/product';

/** US16 : une ligne de stock modifiable (−, saisie, +, enregistrer). */
function StockRow({
  variant,
  onSaved,
  onDelete,
}: {
  variant: ProductVariant;
  onSaved: (variant: ProductVariant) => void;
  onDelete: (variant: ProductVariant) => void;
}) {
  const theme = useTheme();
  const [value, setValue] = useState(String(variant.stock));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const parsed = stockSchema.safeParse(value);
  const isDirty = !parsed.success || parsed.data !== variant.stock;

  const step = (delta: number) => {
    const current = parsed.success ? parsed.data : variant.stock;
    setValue(String(Math.max(0, current + delta)));
    setError(null);
  };

  const save = async () => {
    if (!parsed.success) {
      setError(firstIssueMessage(parsed.error));
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      onSaved(await updateVariantStock(variant.id, parsed.data));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  const stockLabel =
    variant.stock === 0
      ? 'Rupture'
      : variant.stock <= LOW_STOCK_THRESHOLD
        ? 'Stock faible'
        : 'En stock';
  const stockColor =
    variant.stock === 0 ? Danger : variant.stock <= LOW_STOCK_THRESHOLD ? '#E5A000' : Success;

  return (
    <View style={[styles.variantRow, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.variantHeader}>
        <View
          style={[
            styles.swatch,
            {
              backgroundColor: colorHex(variant.color) ?? theme.backgroundSelected,
              borderColor: theme.textSecondary,
            },
          ]}
        />
        <ThemedText type="smallBold" style={styles.flex}>
          {variant.color} · {variant.size}
        </ThemedText>
        <ThemedText type="small" style={{ color: stockColor }}>
          {stockLabel}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Supprimer la variante ${variant.color} ${variant.size}`}
          hitSlop={8}
          onPress={() => onDelete(variant)}>
          <Ionicons name="trash-outline" size={20} color={Danger} />
        </Pressable>
      </View>
      <View style={styles.stockControls}>
        <Button label="−" variant="secondary" onPress={() => step(-1)} style={styles.stepper} />
        <TextInput
          value={value}
          onChangeText={(text) => {
            setValue(text.replace(/[^0-9]/g, ''));
            setError(null);
          }}
          keyboardType="number-pad"
          accessibilityLabel={`Stock ${variant.color} ${variant.size}`}
          maxLength={6}
          style={[styles.stockInput, { color: theme.text, backgroundColor: theme.background }]}
        />
        <Button label="+" variant="secondary" onPress={() => step(1)} style={styles.stepper} />
        <Button
          label="OK"
          onPress={save}
          disabled={!isDirty}
          loading={isSaving}
          style={styles.saveButton}
        />
      </View>
      {error ? (
        <ThemedText type="small" style={{ color: Danger }}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** US15 : couleurs et tailles d'un produit · US16 : stock de chaque variante. */
export default function ProductVariantsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [color, setColor] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<ProductSize[]>([]);
  const [initialStock, setInitialStock] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    getProduct(id)
      .then((loaded) => {
        setProduct(loaded);
        setVariants(loaded.variants);
        setLoadError(null);
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [id]);

  useEffect(load, [load]);

  const retry = () => {
    setLoadError(null);
    load();
  };

  const toggleSize = (size: ProductSize) =>
    setSelectedSizes((current) =>
      current.includes(size) ? current.filter((s) => s !== size) : [...current, size]
    );

  const add = async () => {
    if (!product) return;
    if (selectedSizes.length === 0) {
      setFormError('Choisissez au moins une taille.');
      return;
    }
    const parsed = selectedSizes.map((size) =>
      variantFormSchema.safeParse({ color, size, stock: initialStock })
    );
    const invalid = parsed.find((result) => !result.success);
    if (invalid && !invalid.success) {
      setFormError(firstIssueMessage(invalid.error));
      return;
    }
    const existing = new Set(variants.map((v) => `${v.color.toLowerCase()}|${v.size}`));
    const toCreate = parsed
      .flatMap((result) => (result.success ? [result.data] : []))
      .filter((values) => !existing.has(`${values.color.toLowerCase()}|${values.size}`));
    if (toCreate.length === 0) {
      setFormError('Ces variantes existent déjà.');
      return;
    }

    setFormError(null);
    setIsAdding(true);
    try {
      const created: ProductVariant[] = [];
      for (const values of toCreate) created.push(await addVariant(product.id, values));
      setVariants((current) => sortVariants([...current, ...created]));
      setSelectedSizes([]);
      setInitialStock('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
      load();
    } finally {
      setIsAdding(false);
    }
  };

  const confirmDelete = (variant: ProductVariant) => {
    Alert.alert(
      'Supprimer cette variante ?',
      `${variant.color} · ${variant.size} (stock : ${variant.stock})`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteVariant(variant.id);
              setVariants((current) => current.filter((v) => v.id !== variant.id));
            } catch (err) {
              Alert.alert('Erreur', err instanceof Error ? err.message : String(err));
            }
          },
        },
      ]
    );
  };

  if (loadError) {
    return <ScreenState kind="error" message={loadError} actionLabel="Réessayer" onAction={retry} />;
  }
  if (!product) return <ScreenState kind="loading" message="Chargement des variantes…" />;

  const total = variants.reduce((sum, v) => sum + v.stock, 0);

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: `Stock · ${product.name}` }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="smallBold">Ajouter des variantes</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Choisissez une couleur puis une ou plusieurs tailles.
          </ThemedText>
          <View style={styles.chips}>
            {PRESET_COLORS.map((preset) => (
              <Chip
                key={preset.name}
                label={preset.name}
                swatch={preset.hex}
                selected={color.trim().toLowerCase() === preset.name.toLowerCase()}
                onPress={() => setColor(preset.name)}
              />
            ))}
          </View>
          <FormField
            label="Couleur"
            value={color}
            onChangeText={setColor}
            placeholder="ou saisissez une autre couleur"
            maxLength={40}
          />
          <ThemedText type="smallBold">Tailles</ThemedText>
          <View style={styles.chips}>
            {PRODUCT_SIZES.map((size) => (
              <Chip
                key={size}
                label={size === 'TU' ? 'Taille unique' : size}
                selected={selectedSizes.includes(size)}
                onPress={() => toggleSize(size)}
              />
            ))}
          </View>
          <FormField
            label="Stock initial (par taille)"
            value={initialStock}
            onChangeText={(text) => setInitialStock(text.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="0"
            maxLength={6}
          />
          {formError ? (
            <ThemedText type="small" style={{ color: Danger }} accessibilityLiveRegion="polite">
              {formError}
            </ThemedText>
          ) : null}
          <Button label="Ajouter" onPress={add} loading={isAdding} />

          <View style={styles.summary}>
            <ThemedText type="smallBold">Variantes et stock</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {variants.length} variante{variants.length > 1 ? 's' : ''} · {total} pièce
              {total > 1 ? 's' : ''} au total
            </ThemedText>
          </View>
          {variants.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              Aucune variante pour l’instant : ajoutez les couleurs et tailles disponibles.
            </ThemedText>
          ) : (
            variants.map((variant) => (
              // Keyed on the stock too: a new stock value from the server resets the row.
              <StockRow
                key={`${variant.id}-${variant.stock}`}
                variant={variant}
                onDelete={confirmDelete}
                onSaved={(saved) =>
                  setVariants((current) => current.map((v) => (v.id === saved.id ? saved : v)))
                }
              />
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  summary: {
    marginTop: Spacing.three,
    gap: Spacing.half,
  },
  variantRow: {
    borderRadius: 12,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  variantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stockControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stepper: {
    paddingHorizontal: Spacing.three,
  },
  stockInput: {
    flex: 1,
    minWidth: 56,
    minHeight: 48,
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 16,
  },
  saveButton: {
    paddingHorizontal: Spacing.three,
  },
});
