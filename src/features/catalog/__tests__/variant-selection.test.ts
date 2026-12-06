import {
  availabilityLabel,
  availabilityTone,
  colorsOf,
  defaultSelection,
  findVariant,
  sizeLabel,
  sizesForColor,
} from '@/features/catalog/variant-selection';
import type { Product, ProductVariant } from '@/types/product';

function variant(color: string, size: ProductVariant['size'], stock: number): ProductVariant {
  return { id: `${color}-${size}`, productId: 'p1', color, size, stock };
}

const product: Product = {
  id: 'p1',
  name: 'T-shirt',
  description: '',
  price: 39.9,
  category: 'haut',
  imageUrl: null,
  isActive: true,
  createdAt: '2026-12-01T10:00:00Z',
  tryOnImage: null,
  variants: [
    variant('Blanc', 'S', 0),
    variant('Blanc', 'M', 12),
    variant('Noir', 'L', 2),
    variant('Noir', 'XL', 0),
  ],
};

const empty: Product = { ...product, variants: [] };

describe('colorsOf (US05)', () => {
  it('lists every color once, including sold-out ones', () => {
    expect(colorsOf(product)).toEqual(['Blanc', 'Noir']);
    expect(colorsOf({ ...product, variants: [variant('Noir', 'S', 0)] })).toEqual(['Noir']);
  });

  it('ignores case differences', () => {
    expect(colorsOf({ ...product, variants: [variant('Noir', 'S', 1), variant('noir', 'M', 1)] })).toEqual([
      'Noir',
    ]);
  });

  it('returns an empty list without variants', () => {
    expect(colorsOf(empty)).toEqual([]);
  });
});

describe('sizesForColor (US05)', () => {
  it('keeps every offered size, in size order, with its availability for the color', () => {
    expect(sizesForColor(product, 'Blanc')).toEqual([
      { size: 'S', stock: 0, available: false },
      { size: 'M', stock: 12, available: true },
      { size: 'L', stock: 0, available: false },
      { size: 'XL', stock: 0, available: false },
    ]);
  });

  it('aggregates every color when none is chosen', () => {
    expect(sizesForColor(product, null).map((option) => option.available)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('findVariant (US05)', () => {
  it('finds the matching combination', () => {
    expect(findVariant(product, 'noir', 'L')?.stock).toBe(2);
  });

  it('returns null for a missing combination or an incomplete choice', () => {
    expect(findVariant(product, 'Blanc', 'XL')).toBeNull();
    expect(findVariant(product, null, 'M')).toBeNull();
    expect(findVariant(product, 'Blanc', null)).toBeNull();
  });
});

describe('availabilityLabel (US05)', () => {
  it('says in stock above the low-stock threshold', () => {
    expect(availabilityLabel(variant('Blanc', 'M', 12))).toBe('En stock');
    expect(availabilityTone(variant('Blanc', 'M', 12))).toBe('ok');
  });

  it('warns when few items are left', () => {
    expect(availabilityLabel(variant('Noir', 'L', 3))).toBe('Plus que 3');
    expect(availabilityLabel(variant('Noir', 'L', 1))).toBe('Plus que 1');
    expect(availabilityTone(variant('Noir', 'L', 1))).toBe('low');
  });

  it('says sold out for an empty or missing variant', () => {
    expect(availabilityLabel(variant('Noir', 'XL', 0))).toBe('Rupture');
    expect(availabilityLabel(null)).toBe('Rupture');
  });
});

describe('defaultSelection (US05)', () => {
  it('starts on the first in-stock combination', () => {
    expect(defaultSelection(product)).toEqual({ color: 'Blanc', size: 'M' });
  });

  it('falls back to the first variant when everything is sold out', () => {
    expect(defaultSelection({ ...product, variants: [variant('Noir', 'S', 0)] })).toEqual({
      color: 'Noir',
      size: 'S',
    });
  });

  it('is empty without variants', () => {
    expect(defaultSelection(empty)).toEqual({ color: null, size: null });
  });
});

describe('sizeLabel', () => {
  it('spells out the one-size option', () => {
    expect(sizeLabel('TU')).toBe('Taille unique');
    expect(sizeLabel('M')).toBe('M');
  });
});
