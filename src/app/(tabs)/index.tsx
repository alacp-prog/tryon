import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FilterPanel } from '@/components/catalog/filter-panel';
import { ProductCard } from '@/components/catalog/product-card';
import { SearchBar } from '@/components/catalog/search-bar';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Chip } from '@/components/ui/chip';
import { ScreenState } from '@/components/ui/screen-state';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import {
  countActiveFilters,
  DEFAULT_FILTERS,
  hasCriteria,
  SEARCH_DEBOUNCE_MS,
  type CatalogFilters,
} from '@/features/catalog/filters';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { isSupabaseConfigured, SUPABASE_NOT_CONFIGURED_MESSAGE } from '@/lib/supabase';
import { useFavorites } from '@/providers/favorites-provider';
import { CATALOG_PAGE_SIZE, listActiveProducts } from '@/services/products';
import type { Product } from '@/types/product';

interface CatalogState {
  products: Product[];
  page: number;
  hasMore: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
}

const INITIAL_STATE: CatalogState = {
  products: [],
  page: 0,
  hasMore: true,
  isLoading: true,
  isRefreshing: false,
  error: null,
};

/** US01 : catalogue · US02 : recherche · US03 : filtres · US09 : favoris. */
export default function CatalogScreen() {
  const [state, setState] = useState<CatalogState>(INITIAL_STATE);
  const [searchText, setSearchText] = useState('');
  const [panelFilters, setPanelFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const { ids: favoriteIds, warning: favoritesWarning } = useFavorites();
  const debouncedSearch = useDebouncedValue(searchText, SEARCH_DEBOUNCE_MS);
  const filters: CatalogFilters = {
    ...panelFilters,
    query: debouncedSearch,
    favoritesOnly,
    // Only part of the request key when the chip is on: a heart tap elsewhere doesn't reload.
    favoriteIds: favoritesOnly ? favoriteIds : [],
  };
  const filtersKey = JSON.stringify(filters);
  // Ignore responses of requests made with older criteria (fast typing).
  const requestId = useRef(0);

  const loadPage = useCallback(
    async (page: number, mode: 'replace' | 'append', criteria: CatalogFilters) => {
      const currentRequest = ++requestId.current;
      try {
        const products = await listActiveProducts(page, criteria);
        if (currentRequest !== requestId.current) return;
        setState((previous) => ({
          products: mode === 'replace' ? products : [...previous.products, ...products],
          page,
          hasMore: products.length === CATALOG_PAGE_SIZE,
          isLoading: false,
          isRefreshing: false,
          error: null,
        }));
      } catch (error) {
        if (currentRequest !== requestId.current) return;
        setState((previous) => ({
          ...previous,
          isLoading: false,
          isRefreshing: false,
          error: error instanceof Error ? error.message : 'Erreur inconnue.',
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // New criteria: start again from the first page.
    setState((previous) => ({
      ...previous,
      products: [],
      hasMore: true,
      isLoading: true,
      error: null,
    }));
    loadPage(0, 'replace', JSON.parse(filtersKey) as CatalogFilters);
  }, [loadPage, filtersKey]);

  const refresh = () => {
    setState((previous) => ({ ...previous, isRefreshing: true }));
    loadPage(0, 'replace', filters);
  };

  const loadMore = () => {
    if (state.isLoading || state.isRefreshing || !state.hasMore || state.error) return;
    setState((previous) => ({ ...previous, isLoading: true }));
    loadPage(state.page + 1, 'append', filters);
  };

  const resetCriteria = () => {
    setSearchText('');
    setPanelFilters(DEFAULT_FILTERS);
    setFavoritesOnly(false);
  };

  const applyFilters = (next: CatalogFilters) => {
    setPanelFilters(next);
    setFiltersOpen(false);
  };

  const isFiltering = hasCriteria(filters) || favoritesOnly;

  const renderEmpty = () => {
    if (favoritesOnly && favoriteIds.length === 0) {
      return (
        <ScreenState
          kind="empty"
          message="Aucun favori pour l’instant. Touchez le cœur d’un vêtement pour le retrouver ici."
          actionLabel="Voir tout le catalogue"
          onAction={() => setFavoritesOnly(false)}
        />
      );
    }
    if (isFiltering) {
      return (
        <ScreenState
          kind="empty"
          message="Aucun vêtement ne correspond à votre recherche."
          actionLabel="Effacer la recherche et les filtres"
          onAction={resetCriteria}
        />
      );
    }
    return <ScreenState kind="empty" message="Aucun vêtement disponible pour le moment." />;
  };

  const openProduct = (product: Product) => {
    router.push({ pathname: '/product/[id]', params: { id: product.id } });
  };

  const renderBody = () => {
    if (!isSupabaseConfigured) {
      return <ScreenState kind="error" message={SUPABASE_NOT_CONFIGURED_MESSAGE} />;
    }
    if (state.isLoading && state.products.length === 0) {
      return <ScreenState kind="loading" message="Chargement du catalogue…" />;
    }
    if (state.error && state.products.length === 0) {
      return (
        <ScreenState
          kind="error"
          message={state.error}
          actionLabel="Réessayer"
          onAction={() => {
            setState(INITIAL_STATE);
            loadPage(0, 'replace', filters);
          }}
        />
      );
    }
    return (
      <FlatList
        data={state.products}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <ProductCard product={item} onOpen={openProduct} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={state.isRefreshing} onRefresh={refresh} />}
        ListEmptyComponent={renderEmpty()}
      />
    );
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Catalogue</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Touchez un vêtement pour voir sa fiche et l’essayer.
          </ThemedText>
          <SearchBar
            value={searchText}
            onChangeText={setSearchText}
            activeFilterCount={countActiveFilters(panelFilters)}
            filtersOpen={filtersOpen}
            onToggleFilters={() => setFiltersOpen((open) => !open)}
          />
          <View style={styles.quickFilters}>
            <Chip
              label={favoriteIds.length ? `Favoris (${favoriteIds.length})` : 'Favoris'}
              selected={favoritesOnly}
              accessibilityLabel={`Afficher seulement mes favoris, ${favoriteIds.length} produit${favoriteIds.length > 1 ? 's' : ''}`}
              onPress={() => setFavoritesOnly((value) => !value)}
            />
          </View>
          {favoritesOnly && favoritesWarning ? (
            <ThemedText type="small" themeColor="textSecondary">
              {favoritesWarning}
            </ThemedText>
          ) : null}
          {filtersOpen ? <FilterPanel filters={filters} onApply={applyFilters} /> : null}
        </View>
        {renderBody()}
      </SafeAreaView>
    </ThemedView>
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
    paddingHorizontal: Spacing.three,
  },
  header: {
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  list: {
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    flexGrow: 1,
  },
  row: {
    gap: Spacing.three,
  },
  quickFilters: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
