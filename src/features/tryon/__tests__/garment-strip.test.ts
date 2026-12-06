import { indexOfProduct, stripProducts, tryOnImageUrls } from '@/features/tryon/garment-strip';
import type { Product } from '@/types/product';

function product(id: string, tryOnUrl: string | null): Product {
  return {
    id,
    name: `Produit ${id}`,
    description: '',
    price: 10,
    category: 'haut',
    imageUrl: null,
    isActive: true,
    createdAt: '2026-12-01T10:00:00Z',
    variants: [],
    tryOnImage: tryOnUrl
      ? {
          productId: id,
          imageUrl: tryOnUrl,
          imageWidth: 600,
          imageHeight: 700,
          anchorKind: 'shoulders',
          leftShoulder: { x: 0.3, y: 0.1 },
          rightShoulder: { x: 0.7, y: 0.1 },
          sourceImageUrl: null,
        }
      : null,
  };
}

const a = product('a', 'https://cdn/a.png');
const b = product('b', 'https://cdn/b.png');
const plain = product('c', null);

describe('stripProducts (US08)', () => {
  it('keeps the list when the current garment is in it', () => {
    expect(stripProducts([a, b], b)).toEqual([a, b]);
  });

  it('puts the current garment first when it is missing from the list', () => {
    expect(stripProducts([b], a).map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('drops products without a try-on image', () => {
    expect(stripProducts([a, plain], a).map((p) => p.id)).toEqual(['a']);
  });
});

describe('tryOnImageUrls (US08)', () => {
  it('lists each try-on PNG once', () => {
    expect(tryOnImageUrls([a, b, a, plain])).toEqual(['https://cdn/a.png', 'https://cdn/b.png']);
  });
});

describe('indexOfProduct', () => {
  it('finds the index, or 0 when absent', () => {
    expect(indexOfProduct([a, b], 'b')).toBe(1);
    expect(indexOfProduct([a, b], 'z')).toBe(0);
  });
});
