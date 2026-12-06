import type { ProductCategory, ProductSize } from '@/types/product';

/** US02 + US03 : critères de recherche et de filtrage du catalogue. */
export interface CatalogFilters {
  query: string;
  category: ProductCategory | null;
  color: string | null;
  size: ProductSize | null;
  minPrice: number | null;
  maxPrice: number | null;
  /** US09 : n'afficher que les favoris du client. */
  favoritesOnly: boolean;
  /** US09 : ids des favoris, utilisés seulement quand favoritesOnly est vrai. */
  favoriteIds: readonly string[];
}

export const DEFAULT_FILTERS: CatalogFilters = {
  query: '',
  category: null,
  color: null,
  size: null,
  minPrice: null,
  maxPrice: null,
  favoritesOnly: false,
  favoriteIds: [],
};

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Removes characters that have a meaning in PostgREST `or()` / `ilike` syntax,
 * so a user query can never break or widen the request.
 */
export function sanitizeSearch(query: string): string {
  return query
    .replace(/[%_*,()\\"'.:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** US09 : ids auxquels limiter le catalogue, ou null si le filtre favoris est inactif. */
export function favoritesRestriction(filters: CatalogFilters): string[] | null {
  return filters.favoritesOnly ? [...filters.favoriteIds] : null;
}

/** Combines two optional id restrictions (null = no restriction). */
export function intersectIds(a: string[] | null, b: string[] | null): string[] | null {
  if (a === null) return b;
  if (b === null) return a;
  const kept = new Set(b);
  return a.filter((id) => kept.has(id));
}

/** Number of filters of the panel (excluding the search text and favorites) currently applied. */
export function countActiveFilters(filters: CatalogFilters): number {
  return [
    filters.category,
    filters.color,
    filters.size,
    filters.minPrice,
    filters.maxPrice,
  ].filter((value) => value !== null).length;
}

export function hasCriteria(filters: CatalogFilters): boolean {
  return sanitizeSearch(filters.query) !== '' || countActiveFilters(filters) > 0;
}

/** Parses a price typed in a text field ("49,9" → 49.9). Empty or invalid → null. */
export function parsePriceInput(value: string): number | null {
  const trimmed = value.trim().replace(',', '.');
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Returns an error message when the price range is inconsistent, otherwise null. */
export function priceRangeError(filters: CatalogFilters): string | null {
  if (filters.minPrice !== null && filters.maxPrice !== null && filters.minPrice > filters.maxPrice) {
    return 'Le prix minimum doit être inférieur au prix maximum.';
  }
  return null;
}
