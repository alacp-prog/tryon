import {
  ANCHOR_KINDS,
  PRODUCT_CATEGORIES,
  PRODUCT_SIZES,
  type AnchorKind,
  type Product,
  type ProductCategory,
  type ProductSize,
  type ProductVariant,
  type TryOnImage,
} from '@/types/product';

export interface TryOnImageRow {
  product_id: string;
  image_url: string;
  image_width: number;
  image_height: number;
  anchor_left_shoulder_x: number;
  anchor_left_shoulder_y: number;
  anchor_right_shoulder_x: number;
  anchor_right_shoulder_y: number;
  /** US19 : absente avant la migration 0005. */
  source_image_url?: string | null;
  /** US10 : absente avant la migration 0005 (= épaules). */
  anchor_kind?: string | null;
}

export interface ProductVariantRow {
  id: string;
  product_id: string;
  color: string;
  size: string;
  stock: number;
}

export interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  category: string;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  product_tryon_images?: TryOnImageRow | TryOnImageRow[] | null;
  product_variants?: ProductVariantRow[] | null;
}

/** US10 : 'shoulders' when the column is missing (before 0005) or holds an unknown value. */
export function toAnchorKind(value: string | null | undefined): AnchorKind {
  return (ANCHOR_KINDS as readonly string[]).includes(value ?? '') ? (value as AnchorKind) : 'shoulders';
}

export function toTryOnImage(row: TryOnImageRow): TryOnImage {
  return {
    productId: row.product_id,
    imageUrl: row.image_url,
    imageWidth: row.image_width,
    imageHeight: row.image_height,
    anchorKind: toAnchorKind(row.anchor_kind),
    leftShoulder: { x: row.anchor_left_shoulder_x, y: row.anchor_left_shoulder_y },
    rightShoulder: { x: row.anchor_right_shoulder_x, y: row.anchor_right_shoulder_y },
    sourceImageUrl: row.source_image_url ?? null,
  };
}

function toCategory(value: string): ProductCategory {
  return (PRODUCT_CATEGORIES as readonly string[]).includes(value)
    ? (value as ProductCategory)
    : 'haut';
}

function toSize(value: string): ProductSize {
  return (PRODUCT_SIZES as readonly string[]).includes(value) ? (value as ProductSize) : 'TU';
}

export function toVariant(row: ProductVariantRow): ProductVariant {
  return {
    id: row.id,
    productId: row.product_id,
    color: row.color,
    size: toSize(row.size),
    stock: Math.max(0, Number(row.stock) || 0),
  };
}

/** Variants sorted by color, then by size order (XS → XXL → TU). */
export function sortVariants(variants: ProductVariant[]): ProductVariant[] {
  return [...variants].sort(
    (a, b) =>
      a.color.localeCompare(b.color, 'fr') ||
      PRODUCT_SIZES.indexOf(a.size) - PRODUCT_SIZES.indexOf(b.size)
  );
}

/** Supabase returns a 1-1 relation either as an object or a one-element array. */
function firstTryOnRow(value: ProductRow['product_tryon_images']): TryOnImageRow | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function toProduct(row: ProductRow): Product {
  const tryOnRow = firstTryOnRow(row.product_tryon_images);
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    price: Number(row.price),
    category: toCategory(row.category),
    imageUrl: row.image_url,
    isActive: row.is_active,
    createdAt: row.created_at,
    tryOnImage: tryOnRow ? toTryOnImage(tryOnRow) : null,
    variants: sortVariants((row.product_variants ?? []).map(toVariant)),
  };
}

export function formatPrice(price: number): string {
  return `${price.toFixed(2).replace('.', ',')} TND`;
}
