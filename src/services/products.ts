import { File } from 'expo-file-system';

import {
  DEFAULT_FILTERS,
  favoritesRestriction,
  intersectIds,
  sanitizeSearch,
  type CatalogFilters,
} from '@/features/catalog/filters';
import { getSupabase } from '@/lib/supabase';
import {
  toProduct,
  toVariant,
  type ProductRow,
  type ProductVariantRow,
} from '@/services/product-mapper';
import {
  type AnchorKind,
  type NormalizedPoint,
  type Product,
  type ProductCategory,
  type ProductFormValues,
  type ProductVariant,
  type VariantFormValues,
} from '@/types/product';

const BUCKET = 'product-images';
const PRODUCT_SELECT =
  'id, name, description, price, category, image_url, is_active, created_at, product_tryon_images(*), product_variants(id, product_id, color, size, stock)';
const VARIANT_SELECT = 'id, product_id, color, size, stock';

export const CATALOG_PAGE_SIZE = 20;

/**
 * US03 : ids of products having an in-stock variant matching the color and/or size.
 * Returns null when no variant filter is set.
 */
async function productIdsMatchingVariant(filters: CatalogFilters): Promise<string[] | null> {
  if (!filters.color && !filters.size) return null;
  let request = getSupabase().from('product_variants').select('product_id').gt('stock', 0);
  if (filters.color) request = request.ilike('color', filters.color);
  if (filters.size) request = request.eq('size', filters.size);

  const { data, error } = await request;
  if (error) throw new Error('Impossible d’appliquer les filtres.');
  return [...new Set((data as { product_id: string }[]).map((row) => row.product_id))];
}

/** US01 + US02 + US03 + US09 : catalogue client paginé, avec recherche, filtres et favoris. */
export async function listActiveProducts(
  page: number,
  filters: CatalogFilters = DEFAULT_FILTERS
): Promise<Product[]> {
  const from = page * CATALOG_PAGE_SIZE;
  const favoriteIds = favoritesRestriction(filters);
  if (favoriteIds && favoriteIds.length === 0) return [];
  const variantProductIds = await productIdsMatchingVariant(filters);
  const allowedIds = intersectIds(favoriteIds, variantProductIds);
  if (allowedIds && allowedIds.length === 0) return [];

  let request = getSupabase().from('products').select(PRODUCT_SELECT).eq('is_active', true);

  const query = sanitizeSearch(filters.query);
  if (query) request = request.or(`name.ilike.%${query}%,description.ilike.%${query}%`);
  if (filters.category) request = request.eq('category', filters.category);
  if (filters.minPrice !== null) request = request.gte('price', filters.minPrice);
  if (filters.maxPrice !== null) request = request.lte('price', filters.maxPrice);
  if (allowedIds) request = request.in('id', allowedIds);

  const { data, error } = await request
    .order('created_at', { ascending: false })
    .range(from, from + CATALOG_PAGE_SIZE - 1);

  if (error) throw new Error('Impossible de charger le catalogue.');
  return (data as ProductRow[]).map(toProduct);
}

/** Inner join: only products that have a try-on image. Variants aren't needed in the strip. */
const TRYON_PRODUCT_SELECT =
  'id, name, description, price, category, image_url, is_active, created_at, product_tryon_images!inner(*)';
const TRYON_STRIP_LIMIT = 60;

/** US08 (+ US10) : vêtements essayables, pour en changer pendant l'essayage. */
export async function listTryOnProducts(category?: ProductCategory): Promise<Product[]> {
  let request = getSupabase()
    .from('products')
    .select(TRYON_PRODUCT_SELECT)
    .eq('is_active', true);
  if (category) request = request.eq('category', category);

  const { data, error } = await request
    .order('created_at', { ascending: false })
    .limit(TRYON_STRIP_LIMIT);

  if (error) throw new Error('Impossible de charger les autres vêtements.');
  return (data as ProductRow[]).map(toProduct);
}

export async function listAllProductsForAdmin(): Promise<Product[]> {
  const { data, error } = await getSupabase()
    .from('products')
    .select(PRODUCT_SELECT)
    .order('created_at', { ascending: false });

  if (error) throw new Error('Impossible de charger les produits.');
  return (data as ProductRow[]).map(toProduct);
}

const PRODUCT_NOT_FOUND = 'ProductNotFoundError';

/** US04 : distingue « produit absent ou inactif » d'une vraie erreur réseau. */
export function isProductNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.name === PRODUCT_NOT_FOUND;
}

function productNotFound(): Error {
  const error = new Error('Produit introuvable.');
  error.name = PRODUCT_NOT_FOUND;
  return error;
}

/** Postgres code for a malformed uuid: the id in the URL can't exist. */
const INVALID_UUID = '22P02';

export async function getProduct(id: string): Promise<Product> {
  const { data, error } = await getSupabase()
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('id', id)
    .maybeSingle();

  if (error?.code === INVALID_UUID) throw productNotFound();
  if (error) throw new Error('Impossible de charger le produit.');
  if (!data) throw productNotFound();
  return toProduct(data as ProductRow);
}

/** Uploads a local file to the product bucket and returns its public URL. */
export async function uploadImage(
  localUri: string,
  path: string,
  contentType: string
): Promise<string> {
  const supabase = getSupabase();
  const bytes = await new File(localUri).arrayBuffer();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType, upsert: true });

  if (error) throw new Error('L’envoi de l’image a échoué.');
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

function extensionOf(mimeType: string): string {
  return mimeType === 'image/png' ? 'png' : 'jpg';
}

export async function createProduct(
  values: ProductFormValues,
  image: { uri: string; mimeType: string } | null
): Promise<Product> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('products')
    .insert({
      name: values.name,
      description: values.description,
      price: values.price,
      category: values.category,
    })
    .select(PRODUCT_SELECT)
    .single();

  if (error || !data) throw new Error('La création du produit a échoué.');
  const created = toProduct(data as ProductRow);
  if (!image) return created;

  const imageUrl = await uploadImage(
    image.uri,
    `${created.id}/catalog.${extensionOf(image.mimeType)}`,
    image.mimeType
  );
  const { error: updateError } = await supabase
    .from('products')
    .update({ image_url: imageUrl })
    .eq('id', created.id);

  if (updateError) throw new Error('Produit créé, mais l’image n’a pas pu être associée.');
  return { ...created, imageUrl };
}

/** US13 : le responsable modifie un produit (et éventuellement sa photo). */
export async function updateProduct(
  id: string,
  values: ProductFormValues,
  image: { uri: string; mimeType: string } | null
): Promise<Product> {
  const changes: Record<string, unknown> = {
    name: values.name,
    description: values.description,
    price: values.price,
    category: values.category,
  };
  if (image) {
    // Cache-busting suffix so clients reload a replaced photo.
    changes.image_url = await uploadImage(
      image.uri,
      `${id}/catalog-${Date.now()}.${extensionOf(image.mimeType)}`,
      image.mimeType
    );
  }

  const { data, error } = await getSupabase()
    .from('products')
    .update(changes)
    .eq('id', id)
    .select(PRODUCT_SELECT)
    .single();

  if (error || !data) throw new Error('La modification du produit a échoué.');
  return toProduct(data as ProductRow);
}

/** US14 : active ou désactive un produit (un produit inactif disparaît du catalogue). */
export async function setProductActive(id: string, isActive: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from('products')
    .update({ is_active: isActive })
    .eq('id', id);

  if (error) {
    throw new Error(
      isActive ? 'La réactivation du produit a échoué.' : 'La désactivation du produit a échoué.'
    );
  }
}

/** US15 : ajoute une variante couleur × taille. */
export async function addVariant(
  productId: string,
  values: VariantFormValues
): Promise<ProductVariant> {
  const { data, error } = await getSupabase()
    .from('product_variants')
    .insert({ product_id: productId, color: values.color, size: values.size, stock: values.stock })
    .select(VARIANT_SELECT)
    .single();

  if (error?.code === '23505') {
    throw new Error(`La variante ${values.color} / ${values.size} existe déjà.`);
  }
  if (error || !data) throw new Error('L’ajout de la variante a échoué.');
  return toVariant(data as ProductVariantRow);
}

/** US15 : supprime une variante. */
export async function deleteVariant(variantId: string): Promise<void> {
  const { error } = await getSupabase().from('product_variants').delete().eq('id', variantId);
  if (error) throw new Error('La suppression de la variante a échoué.');
}

/** US16 : met à jour la quantité réelle en stock d'une variante. */
export async function updateVariantStock(variantId: string, stock: number): Promise<ProductVariant> {
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error('Le stock doit être un nombre entier positif.');
  }
  const { data, error } = await getSupabase()
    .from('product_variants')
    .update({ stock })
    .eq('id', variantId)
    .select(VARIANT_SELECT)
    .single();

  if (error || !data) throw new Error('La mise à jour du stock a échoué.');
  return toVariant(data as ProductVariantRow);
}

export interface SaveTryOnImageInput {
  productId: string;
  localUri: string;
  width: number;
  height: number;
  /** US10 : épaules, hanches ou tête ; les deux points ci-dessous sont les points A / B. */
  anchorKind: AnchorKind;
  leftShoulder: NormalizedPoint;
  rightShoulder: NormalizedPoint;
  /** US19 : photo d'origine du détourage, null pour un PNG importé à la main. */
  sourceImageUrl: string | null;
  /** US19 : PNG déjà présent dans le bucket (détourage) : pas de nouvel envoi. */
  uploadedUrl?: string | null;
}

export async function saveTryOnImage(input: SaveTryOnImageInput): Promise<void> {
  // Cache-busting suffix so clients reload a replaced garment image.
  const imageUrl =
    input.uploadedUrl ??
    (await uploadImage(input.localUri, `${input.productId}/tryon-${Date.now()}.png`, 'image/png'));

  const { error } = await getSupabase()
    .from('product_tryon_images')
    .upsert({
      product_id: input.productId,
      image_url: imageUrl,
      image_width: input.width,
      image_height: input.height,
      anchor_kind: input.anchorKind,
      anchor_left_shoulder_x: input.leftShoulder.x,
      anchor_left_shoulder_y: input.leftShoulder.y,
      anchor_right_shoulder_x: input.rightShoulder.x,
      anchor_right_shoulder_y: input.rightShoulder.y,
      source_image_url: input.sourceImageUrl,
      updated_at: new Date().toISOString(),
    });

  if (error) throw new Error('L’enregistrement de l’image d’essayage a échoué.');
}
