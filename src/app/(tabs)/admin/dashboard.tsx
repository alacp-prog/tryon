import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BarRow, DashboardSection, StatTile } from '@/components/admin/dashboard-parts';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ScreenState } from '@/components/ui/screen-state';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { plural, type DashboardStats } from '@/features/admin/dashboard';
import { fetchDashboardStats } from '@/services/dashboard';
import { formatPrice } from '@/services/product-mapper';

/** US17 : tableau de bord du responsable. */
export default function DashboardScreen() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(() => {
    fetchDashboardStats()
      .then((next) => {
        setStats(next);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setIsRefreshing(false));
  }, []);

  // Fresh numbers every time the manager comes back to this screen.
  useFocusEffect(load);

  const refresh = () => {
    setIsRefreshing(true);
    load();
  };

  if (error && !stats) {
    return <ScreenState kind="error" message={error} actionLabel="Réessayer" onAction={refresh} />;
  }
  if (!stats) return <ScreenState kind="loading" message="Calcul des statistiques…" />;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}>
        {error ? (
          <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
            {error}
          </ThemedText>
        ) : null}

        <DashboardSection title="Produits">
          <View style={styles.grid}>
            <StatTile label="Actifs" value={String(stats.activeProducts)} hint="visibles en boutique" />
            <StatTile label="Inactifs" value={String(stats.inactiveProducts)} hint="masqués aux clients" />
            <StatTile
              label="Essayables"
              value={String(stats.tryableProducts)}
              hint="actifs avec image d’essayage"
            />
          </View>
        </DashboardSection>

        <DashboardSection title="Stock">
          <View style={styles.grid}>
            <StatTile label="Stock total" value={plural(stats.totalStock, 'pièce')} />
            <StatTile label="Valeur du stock" value={formatPrice(stats.stockValue)} />
            <StatTile
              label="Ruptures"
              value={plural(stats.outOfStockVariants, 'variante')}
              hint="stock à 0"
              status={stats.outOfStockVariants > 0 ? 'critical' : null}
            />
            <StatTile
              label="Stock faible"
              value={plural(stats.lowStockVariants, 'variante')}
              hint="3 pièces ou moins"
              status={stats.lowStockVariants > 0 ? 'warning' : null}
            />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Tous produits confondus, actifs ou non.
          </ThemedText>
        </DashboardSection>

        <DashboardSection title="Répartition par catégorie">
          {stats.categories.map((row) => (
            <BarRow
              key={row.category}
              label={row.label}
              ratio={row.ratio}
              valueText={`${plural(row.products, 'produit')} · ${plural(row.stock, 'pièce')}`}
            />
          ))}
        </DashboardSection>

        <DashboardSection title="Les plus essayés (30 derniers jours)">
          {stats.topTried.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              Aucun essai enregistré sur les 30 derniers jours.
            </ThemedText>
          ) : (
            stats.topTried.map((item, index) => (
              <BarRow
                key={item.productId}
                label={`${index + 1}. ${item.name}`}
                ratio={item.ratio}
                valueText={plural(item.tries, 'essai')}
              />
            ))
          )}
        </DashboardSection>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
