import {
  anchorsSchema,
  availableColors,
  availableSizes,
  loginSchema,
  productFormSchema,
  stockSchema,
  totalStock,
  variantFormSchema,
  type Product,
} from '@/types/product';

describe('productFormSchema', () => {
  const valid = { name: 'Chemise lin', description: '', price: '49,90', category: 'haut' };

  it('accepts a comma decimal price', () => {
    const result = productFormSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data?.price).toBeCloseTo(49.9);
  });

  it.each([
    [{ ...valid, price: '' }, 'Le prix est obligatoire.'],
    [{ ...valid, price: 'abc' }, 'Le prix doit être un nombre.'],
    [{ ...valid, price: '-3' }, 'Le prix ne peut pas être négatif.'],
    [{ ...valid, name: 'A' }, 'Le nom doit contenir au moins 2 caractères.'],
    [{ ...valid, category: undefined }, 'Choisissez une catégorie.'],
  ])('rejects %o', (input, message) => {
    const result = productFormSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('loginSchema', () => {
  it('rejects an invalid e-mail', () => {
    expect(loginSchema.safeParse({ email: 'pas-un-mail', password: 'secret123' }).success).toBe(
      false
    );
  });
});

describe('anchorsSchema', () => {
  it('requires the left shoulder to be left of the right one', () => {
    const result = anchorsSchema.safeParse({
      leftShoulder: { x: 0.8, y: 0.2 },
      rightShoulder: { x: 0.2, y: 0.2 },
    });
    expect(result.success).toBe(false);
  });
});

describe('variantFormSchema (US15)', () => {
  it('accepts a color, a size and an empty stock (0)', () => {
    const result = variantFormSchema.safeParse({ color: ' Noir ', size: 'M', stock: '' });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ color: 'Noir', size: 'M', stock: 0 });
  });

  it.each([
    [{ color: '', size: 'M', stock: '1' }, 'Choisissez ou saisissez une couleur.'],
    [{ color: 'Noir', size: 'XXXL', stock: '1' }, 'Choisissez une taille.'],
    [{ color: 'Noir', size: 'M', stock: '-1' }, 'Le stock doit être un nombre entier positif.'],
  ])('rejects %o', (input, message) => {
    const result = variantFormSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(message);
  });
});

describe('stockSchema (US16)', () => {
  it('accepts positive integers only', () => {
    expect(stockSchema.safeParse('12').data).toBe(12);
    expect(stockSchema.safeParse('1.5').success).toBe(false);
    expect(stockSchema.safeParse('abc').success).toBe(false);
    expect(stockSchema.safeParse('200000').success).toBe(false);
  });
});

describe('stock helpers (US15 + US16)', () => {
  const base: Product = {
    id: 'p1',
    name: 'Jean',
    description: '',
    price: 100,
    category: 'bas',
    imageUrl: null,
    isActive: true,
    createdAt: '2026-11-18T10:00:00Z',
    tryOnImage: null,
    variants: [],
  };

  it('returns null when there is no variant', () => {
    expect(totalStock(base)).toBeNull();
  });

  it('sums stock and lists only in-stock colors and sizes', () => {
    const product: Product = {
      ...base,
      variants: [
        { id: 'v1', productId: 'p1', color: 'Bleu', size: 'L', stock: 2 },
        { id: 'v2', productId: 'p1', color: 'Bleu', size: 'S', stock: 3 },
        { id: 'v3', productId: 'p1', color: 'Noir', size: 'M', stock: 0 },
      ],
    };
    expect(totalStock(product)).toBe(5);
    expect(availableColors(product)).toEqual(['Bleu']);
    expect(availableSizes(product)).toEqual(['S', 'L']);
  });
});
