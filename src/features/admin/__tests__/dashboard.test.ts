import { categoryBreakdown, parseDashboardStats, plural } from '@/features/admin/dashboard';

const rpcAnswer = {
  active_products: 6,
  inactive_products: 1,
  tryable_products: 3,
  total_stock: '50',
  out_of_stock_variants: 2,
  low_stock_variants: 3,
  stock_value: '4321.50',
  by_category: [
    { category: 'haut', products: 3, stock: 36 },
    { category: 'bas', products: 1, stock: 9 },
  ],
  top_tried: [
    { product_id: 'b', name: 'Jean droit', tries: 4 },
    { product_id: 'a', name: 'T-shirt', tries: 8 },
  ],
};

describe('parseDashboardStats (US17)', () => {
  it('converts counts and sums, even sent as strings', () => {
    const stats = parseDashboardStats(rpcAnswer);
    expect(stats.activeProducts).toBe(6);
    expect(stats.totalStock).toBe(50);
    expect(stats.stockValue).toBeCloseTo(4321.5);
    expect(stats.outOfStockVariants).toBe(2);
    expect(stats.lowStockVariants).toBe(3);
  });

  it('sorts the most tried products and scales their bars', () => {
    const { topTried } = parseDashboardStats(rpcAnswer);
    expect(topTried.map((item) => item.name)).toEqual(['T-shirt', 'Jean droit']);
    expect(topTried.map((item) => item.ratio)).toEqual([1, 0.5]);
  });

  it('keeps at most five products', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ product_id: `p${i}`, name: `P${i}`, tries: i }));
    expect(parseDashboardStats({ ...rpcAnswer, top_tried: many }).topTried).toHaveLength(5);
  });

  it('tolerates missing lists and bad numbers', () => {
    const stats = parseDashboardStats({
      ...rpcAnswer,
      by_category: null,
      top_tried: undefined,
      total_stock: 'abc',
    });
    expect(stats.topTried).toEqual([]);
    expect(stats.totalStock).toBe(0);
    expect(stats.categories).toHaveLength(5);
  });

  it('rejects an answer that is not an object', () => {
    expect(() => parseDashboardStats(null)).toThrow('Statistiques illisibles.');
  });
});

describe('categoryBreakdown (US17)', () => {
  it('lists every category in order, with zeros for empty ones', () => {
    const rows = categoryBreakdown([
      { category: 'bas', products: 2, stock: 10 },
      { category: 'haut', products: 4, stock: 20 },
    ]);
    expect(rows.map((row) => row.category)).toEqual(['haut', 'bas', 'robe', 'veste', 'accessoire']);
    expect(rows[0]).toEqual({ category: 'haut', label: 'Haut', products: 4, stock: 20, ratio: 1 });
    expect(rows[1].ratio).toBe(0.5);
    expect(rows[2]).toMatchObject({ products: 0, stock: 0, ratio: 0 });
  });

  it('handles an empty shop', () => {
    expect(categoryBreakdown([]).every((row) => row.ratio === 0)).toBe(true);
  });
});

describe('plural', () => {
  it('agrees with the number', () => {
    expect(plural(1, 'essai')).toBe('1 essai');
    expect(plural(3, 'essai')).toBe('3 essais');
    expect(plural(0, 'variante')).toBe('0 variante');
  });
});
