import {
  countActiveFilters,
  DEFAULT_FILTERS,
  hasCriteria,
  parsePriceInput,
  priceRangeError,
  sanitizeSearch,
} from '@/features/catalog/filters';

describe('sanitizeSearch (US02)', () => {
  it('trims and collapses spaces', () => {
    expect(sanitizeSearch('  robe   rouge ')).toBe('robe rouge');
  });

  it('removes characters that would break the PostgREST filter', () => {
    expect(sanitizeSearch('jean,(bleu)%*')).toBe('jean bleu');
  });

  it('limits the length', () => {
    expect(sanitizeSearch('a'.repeat(200))).toHaveLength(80);
  });
});

describe('filters (US03)', () => {
  it('counts only applied filters, not the search text', () => {
    expect(countActiveFilters(DEFAULT_FILTERS)).toBe(0);
    expect(
      countActiveFilters({ ...DEFAULT_FILTERS, query: 'robe', category: 'robe', size: 'M' })
    ).toBe(2);
  });

  it('detects when criteria are set', () => {
    expect(hasCriteria(DEFAULT_FILTERS)).toBe(false);
    expect(hasCriteria({ ...DEFAULT_FILTERS, query: '  ' })).toBe(false);
    expect(hasCriteria({ ...DEFAULT_FILTERS, query: 'jean' })).toBe(true);
    expect(hasCriteria({ ...DEFAULT_FILTERS, color: 'Noir' })).toBe(true);
  });

  it('parses price inputs', () => {
    expect(parsePriceInput('49,9')).toBeCloseTo(49.9);
    expect(parsePriceInput('')).toBeNull();
    expect(parsePriceInput('abc')).toBeNull();
    expect(parsePriceInput('-5')).toBeNull();
  });

  it('rejects an inverted price range', () => {
    expect(priceRangeError({ ...DEFAULT_FILTERS, minPrice: 100, maxPrice: 50 })).toMatch(/minimum/);
    expect(priceRangeError({ ...DEFAULT_FILTERS, minPrice: 10, maxPrice: 50 })).toBeNull();
  });
});
