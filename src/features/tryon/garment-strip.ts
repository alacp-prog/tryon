import type { Product } from '@/types/product';

/**
 * US08 : vêtements de la bande d'essayage. Le vêtement porté reste toujours visible,
 * même s'il n'est pas dans la liste chargée (autre catégorie, liste tronquée).
 */
export function stripProducts(products: readonly Product[], current: Product): Product[] {
  const tryable = products.filter((product) => product.tryOnImage !== null);
  if (current.tryOnImage === null || tryable.some((product) => product.id === current.id)) {
    return tryable;
  }
  return [current, ...tryable];
}

/** PNG to prefetch so switching garments is instant (US08). */
export function tryOnImageUrls(products: readonly Product[]): string[] {
  const urls = products.flatMap((product) => (product.tryOnImage ? [product.tryOnImage.imageUrl] : []));
  return [...new Set(urls)];
}

export function indexOfProduct(products: readonly Product[], id: string): number {
  return Math.max(
    0,
    products.findIndex((product) => product.id === id)
  );
}
