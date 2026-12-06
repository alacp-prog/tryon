import type { ProductCategory, ProductSize } from '@/types/product';

/** US02 + US03 : critères de recherche et de filtrage du catalogue. */
export interface CatalogFilters {
  query: string;
  category: ProductCategory | null;
  color: string | null;
  size: ProductSize | null;
  minPrice: number | null;
  maxPrice: number | null;
}

export const DEFAULT_FILTERS: CatalogFilters = {
  query: '',
  category: null,
  color: null,
  size: null,
  minPrice: null,
  maxPrice: null,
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

/** Number of filters (excluding the search text) currently applied. */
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
