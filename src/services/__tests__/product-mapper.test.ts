import {
  formatPrice,
  toAnchorKind,
  toProduct,
  toVariant,
  type ProductRow,
  type TryOnImageRow,
} from '@/services/product-mapper';
import { validateTryOnFile } from '@/services/admin-image-picker';

jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));

const tryOnRow: TryOnImageRow = {
  product_id: 'p1',
  image_url: 'https://cdn/tryon.png',
  image_width: 600,
  image_height: 800,
  anchor_left_shoulder_x: 0.3,
  anchor_left_shoulder_y: 0.15,
  anchor_right_shoulder_x: 0.7,
  anchor_right_shoulder_y: 0.15,
};

const row: ProductRow = {
  id: 'p1',
  name: 'Veste',
  description: null,
  price: '89.50',
  category: 'veste',
  image_url: null,
  is_active: true,
  created_at: '2026-11-07T10:00:00Z',
  product_tryon_images: [tryOnRow],
};

describe('toProduct', () => {
  it('maps a row with its try-on image', () => {
    const product = toProduct(row);
    expect(product.price).toBe(89.5);
    expect(product.description).toBe('');
    expect(product.tryOnImage?.leftShoulder).toEqual({ x: 0.3, y: 0.15 });
  });

  it('reads the anchor kind, shoulders by default (US10)', () => {
    expect(toProduct(row).tryOnImage?.anchorKind).toBe('shoulders');
    expect(
      toProduct({ ...row, product_tryon_images: { ...tryOnRow, anchor_kind: 'hips' } }).tryOnImage
        ?.anchorKind
    ).toBe('hips');
    expect(toAnchorKind('head')).toBe('head');
    expect(toAnchorKind('genoux')).toBe('shoulders');
    expect(toAnchorKind(null)).toBe('shoulders');
  });

  it('keeps the cutout source photo when there is one (US19)', () => {
    expect(toProduct(row).tryOnImage?.sourceImageUrl).toBeNull();
    const withSource = toProduct({
      ...row,
      product_tryon_images: { ...tryOnRow, source_image_url: 'https://cdn/src.jpg' },
    });
    expect(withSource.tryOnImage?.sourceImageUrl).toBe('https://cdn/src.jpg');
  });

  it('marks products without try-on image as not tryable', () => {
    expect(toProduct({ ...row, product_tryon_images: [] }).tryOnImage).toBeNull();
    expect(toProduct({ ...row, product_tryon_images: null }).tryOnImage).toBeNull();
  });
});

describe('variants (US15 + US16)', () => {
  it('maps and sorts variants by color then size', () => {
    const product = toProduct({
      ...row,
      product_variants: [
        { id: 'v1', product_id: 'p1', color: 'Noir', size: 'L', stock: 1 },
        { id: 'v2', product_id: 'p1', color: 'Bleu', size: 'XL', stock: 4 },
        { id: 'v3', product_id: 'p1', color: 'Bleu', size: 'S', stock: 0 },
      ],
    });
    expect(product.variants.map((v) => `${v.color}-${v.size}`)).toEqual([
      'Bleu-S',
      'Bleu-XL',
      'Noir-L',
    ]);
  });

  it('defaults to an empty list and never returns a negative stock', () => {
    expect(toProduct(row).variants).toEqual([]);
    expect(toVariant({ id: 'v', product_id: 'p1', color: 'Noir', size: 'M', stock: -3 }).stock).toBe(0);
  });
});

describe('formatPrice', () => {
  it('uses a comma and TND', () => {
    expect(formatPrice(12)).toBe('12,00 TND');
  });
});

describe('validateTryOnFile', () => {
  const png = { uri: 'file:///a.png', mimeType: 'image/png', width: 800, height: 1000, fileSize: 1000 };

  it('accepts a large enough PNG', () => {
    expect(validateTryOnFile(png)).toBeNull();
  });

  it('rejects JPEG, tiny and heavy files', () => {
    expect(validateTryOnFile({ ...png, mimeType: 'image/jpeg' })).toMatch(/PNG/);
    expect(validateTryOnFile({ ...png, width: 100 })).toMatch(/trop petite/);
    expect(validateTryOnFile({ ...png, fileSize: 6 * 1024 * 1024 })).toMatch(/trop lourde/);
  });
});
