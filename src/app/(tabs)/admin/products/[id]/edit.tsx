import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { ProductForm } from '@/components/admin/product-form';
import { ThemedText } from '@/components/themed-text';
import { ScreenState } from '@/components/ui/screen-state';
import { Accent, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getProduct, setProductActive, updateProduct } from '@/services/products';
import type { Product } from '@/types/product';

/** US13 : le responsable modifie un produit · US14 : il peut aussi le désactiver. */
export default function EditProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [product, setProduct] = useState<Product | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!id) return;
    getProduct(id)
      .then((loaded) => {
        setProduct(loaded);
        setIsActive(loaded.isActive);
      })
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : String(err)));
  }, [id]);

  if (loadError) return <ScreenState kind="error" message={loadError} />;
  if (!product) return <ScreenState kind="loading" message="Chargement du produit…" />;

  const toggleActive = (value: boolean) => {
    if (value) {
      setIsActive(true);
      return;
    }
    Alert.alert(
      'Désactiver ce produit ?',
      'Il ne sera plus proposé dans le catalogue client. Vous pourrez le réactiver à tout moment.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Désactiver', style: 'destructive', onPress: () => setIsActive(false) },
      ]
    );
  };

  return (
    <ProductForm
      initialValues={{
        name: product.name,
        description: product.description,
        price: product.price.toString().replace('.', ','),
        category: product.category,
        imageUrl: product.imageUrl,
      }}
      submitLabel="Enregistrer les modifications"
      onSubmit={async (values, image) => {
        await updateProduct(
          product.id,
          values,
          image ? { uri: image.uri, mimeType: image.mimeType } : null
        );
        if (isActive !== product.isActive) await setProductActive(product.id, isActive);
        Alert.alert('Produit modifié', 'Les modifications sont enregistrées.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      }}>
      <View style={[styles.activeRow, { backgroundColor: theme.backgroundElement }]}>
        <View style={styles.activeText}>
          <ThemedText type="smallBold">Produit actif</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {isActive
              ? 'Visible dans le catalogue client.'
              : 'Masqué du catalogue client (désactivé).'}
          </ThemedText>
        </View>
        <Switch
          value={isActive}
          onValueChange={toggleActive}
          trackColor={{ true: Accent }}
          accessibilityLabel="Produit actif"
        />
      </View>
    </ProductForm>
  );
}

const styles = StyleSheet.create({
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
  },
  activeText: {
    flex: 1,
    gap: Spacing.half,
  },
});
