import { productStockStatus } from '@/features/catalog/product-stock';
import type { Product, ProductVariant } from '@/types/product';

const base: Product = {
  id: 'p1',
  name: 'Jean',
  description: '',
  price: 100,
  category: 'bas',
  imageUrl: null,
  isActive: true,
  createdAt: '2026-12-01T10:00:00Z',
  tryOnImage: null,
  variants: [],
};

function withStock(...stocks: number[]): Product {
  const variants: ProductVariant[] = stocks.map((stock, index) => ({
    id: `v${index}`,
    productId: 'p1',
    color: 'Bleu',
    size: 'M',
    stock,
  }));
  return { ...base, variants };
}

describe('productStockStatus (US04)', () => {
  it('is neutral when the product has no variant', () => {
    expect(productStockStatus(base)).toEqual({
      label: 'Disponibilité à confirmer en boutique',
      tone: 'neutral',
    });
  });

  it('reports a sold-out product', () => {
    expect(productStockStatus(withStock(0, 0)).tone).toBe('out');
  });

  it('warns when the total stock is low', () => {
    expect(productStockStatus(withStock(1))).toEqual({
      label: 'Stock faible : plus que 1 pièce',
      tone: 'low',
    });
    expect(productStockStatus(withStock(1, 2)).label).toBe('Stock faible : plus que 3 pièces');
  });

  it('is in stock above the threshold', () => {
    expect(productStockStatus(withStock(2, 5))).toEqual({ label: 'En stock', tone: 'ok' });
  });
});
