import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { ScreenState } from '@/components/ui/screen-state';
import { Accent, BottomTabInset, Danger, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signOut } from '@/services/auth';
import { formatPrice } from '@/services/product-mapper';
import { listAllProductsForAdmin, setProductActive } from '@/services/products';
import { LOW_STOCK_THRESHOLD, totalStock, type Product } from '@/types/product';

function stockSummary(product: Product): { text: string; color?: string } {
  const stock = totalStock(product);
  if (stock === null) return { text: 'Aucune variante' };
  if (stock === 0) return { text: 'Rupture de stock', color: Danger };
  const text = `${stock} en stock · ${product.variants.length} variante${product.variants.length > 1 ? 's' : ''}`;
  return stock <= LOW_STOCK_THRESHOLD ? { text, color: '#E5A000' } : { text };
}

export default function AdminProductsScreen() {
  const theme = useTheme();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    listAllProductsForAdmin()
      .then(setProducts)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  // Reload when coming back from the creation / edit / stock / try-on image screens.
  useFocusEffect(load);

  /** US14 : désactivation (avec confirmation) ou réactivation d'un produit. */
  const changeActive = (product: Product, isActive: boolean) => {
    const apply = async () => {
      setProducts((current) =>
        current?.map((p) => (p.id === product.id ? { ...p, isActive } : p)) ?? current
      );
      try {
        await setProductActive(product.id, isActive);
      } catch (err) {
        setProducts((current) =>
          current?.map((p) => (p.id === product.id ? { ...p, isActive: !isActive } : p)) ?? current
        );
        Alert.alert('Produit', err instanceof Error ? err.message : String(err));
      }
    };
    if (isActive) {
      apply();
      return;
    }
    Alert.alert(
      'Désactiver ce produit ?',
      `« ${product.name} » ne sera plus proposé aux clients. Vous pourrez le réactiver.`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Désactiver', style: 'destructive', onPress: apply },
      ]
    );
  };

  const logout = async () => {
    try {
      await signOut();
    } catch (err) {
      Alert.alert('Déconnexion', err instanceof Error ? err.message : String(err));
    }
  };

  if (error) {
    return <ScreenState kind="error" message={error} actionLabel="Réessayer" onAction={load} />;
  }
  if (!products) {
    return <ScreenState kind="loading" message="Chargement des produits…" />;
  }

  return (
    <ThemedView style={styles.container}>
      <FlatList
        data={products}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button
              label="Tableau de bord"
              variant="secondary"
              onPress={() => router.push('/admin/dashboard')}
            />
            <Button label="Ajouter un produit" onPress={() => router.push('/admin/products/new')} />
          </View>
        }
        ListEmptyComponent={
          <ThemedText themeColor="textSecondary" style={styles.empty}>
            Aucun produit. Commencez par en ajouter un.
          </ThemedText>
        }
        renderItem={({ item }) => {
          const stock = stockSummary(item);
          return (
            <View
              style={[
                styles.card,
                { backgroundColor: theme.backgroundElement, opacity: item.isActive ? 1 : 0.6 },
              ]}>
              <View style={styles.row}>
                <Image
                  source={item.imageUrl ? { uri: item.imageUrl } : undefined}
                  style={styles.thumb}
                  contentFit="cover"
                />
                <View style={styles.rowInfo}>
                  <View style={styles.titleRow}>
                    <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
                      {item.name}
                    </ThemedText>
                    {!item.isActive ? (
                      <View style={styles.inactiveBadge}>
                        <ThemedText type="small" style={styles.inactiveText}>
                          Inactif
                        </ThemedText>
                      </View>
                    ) : null}
                  </View>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatPrice(item.price)} ·{' '}
                    {item.tryOnImage ? 'Essayable' : 'Pas d’image d’essayage'}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={stock.color ? { color: stock.color } : undefined}>
                    {stock.text}
                  </ThemedText>
                </View>
                <Switch
                  value={item.isActive}
                  onValueChange={(value) => changeActive(item, value)}
                  trackColor={{ true: Accent }}
                  accessibilityLabel={`${item.name} actif`}
                />
              </View>
              <View style={styles.actions}>
                <Button
                  label="Modifier"
                  variant="secondary"
                  style={styles.action}
                  onPress={() =>
                    router.push({ pathname: '/admin/products/[id]/edit', params: { id: item.id } })
                  }
                />
                <Button
                  label="Stock"
                  variant="secondary"
                  style={styles.action}
                  onPress={() =>
                    router.push({
                      pathname: '/admin/products/[id]/variants',
                      params: { id: item.id },
                    })
                  }
                />
                <Button
                  label="Essayage"
                  variant="secondary"
                  style={styles.action}
                  onPress={() =>
                    router.push({
                      pathname: '/admin/products/[id]/tryon-image',
                      params: { id: item.id },
                    })
                  }
                />
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          <Button label="Se déconnecter" variant="secondary" onPress={logout} />
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    padding: Spacing.three,
    gap: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  header: {
    marginBottom: Spacing.two,
    gap: Spacing.two,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
  card: {
    padding: Spacing.two,
    borderRadius: 12,
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  title: {
    flexShrink: 1,
  },
  inactiveBadge: {
    backgroundColor: Danger,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
  },
  inactiveText: {
    color: '#FFFFFF',
    fontWeight: 700,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    flex: 1,
    paddingHorizontal: Spacing.two,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 8,
  },
  rowInfo: {
    flex: 1,
    gap: Spacing.half,
  },
});
