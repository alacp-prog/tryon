import type { StockTone } from '@/features/catalog/product-stock';
import {
  LOW_STOCK_THRESHOLD,
  PRODUCT_SIZES,
  type Product,
  type ProductSize,
  type ProductVariant,
} from '@/types/product';

/** US05 : une taille proposée pour la couleur choisie. */
export interface SizeOption {
  size: ProductSize;
  /** Stock of the variant for the chosen color (0 if the combination doesn't exist). */
  stock: number;
  available: boolean;
}

export interface VariantSelection {
  color: string | null;
  size: ProductSize | null;
}

const sameColor = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every color of the product, in the variants order, including sold-out ones. */
export function colorsOf(product: Product): string[] {
  const colors: string[] = [];
  for (const variant of product.variants) {
    if (!colors.some((color) => sameColor(color, variant.color))) colors.push(variant.color);
  }
  return colors;
}

/**
 * Every size the product exists in (any color), flagged as available or not for `color`.
 * Without a color, a size is available if any color has it in stock.
 */
export function sizesForColor(product: Product, color: string | null): SizeOption[] {
  const offered = new Set(product.variants.map((variant) => variant.size));
  return PRODUCT_SIZES.filter((size) => offered.has(size)).map((size) => {
    const matching = product.variants.filter(
      (variant) => variant.size === size && (color === null || sameColor(variant.color, color))
    );
    const stock = matching.reduce((sum, variant) => sum + variant.stock, 0);
    return { size, stock, available: stock > 0 };
  });
}

export function findVariant(
  product: Product,
  color: string | null,
  size: ProductSize | null
): ProductVariant | null {
  if (color === null || size === null) return null;
  return (
    product.variants.find((variant) => variant.size === size && sameColor(variant.color, color)) ??
    null
  );
}

export function availabilityTone(variant: ProductVariant | null): Exclude<StockTone, 'neutral'> {
  if (!variant || variant.stock <= 0) return 'out';
  return variant.stock <= LOW_STOCK_THRESHOLD ? 'low' : 'ok';
}

/** « En stock », « Plus que N » (stock faible) ou « Rupture » (épuisé ou combinaison absente). */
export function availabilityLabel(variant: ProductVariant | null): string {
  const tone = availabilityTone(variant);
  if (tone === 'out') return 'Rupture';
  return tone === 'low' ? `Plus que ${variant?.stock}` : 'En stock';
}

/** First in-stock combination, so the sheet opens on something the client can buy. */
export function defaultSelection(product: Product): VariantSelection {
  const inStock = product.variants.find((variant) => variant.stock > 0);
  const first = inStock ?? product.variants[0];
  return first ? { color: first.color, size: first.size } : { color: null, size: null };
}

export function sizeLabel(size: ProductSize): string {
  return size === 'TU' ? 'Taille unique' : size;
}
