import { LOW_STOCK_THRESHOLD, totalStock, type Product } from '@/types/product';

export type StockTone = 'neutral' | 'ok' | 'low' | 'out';

export interface StockStatus {
  label: string;
  tone: StockTone;
}

/** US04 : état du stock global d'un produit, affiché sur la fiche. */
export function productStockStatus(product: Product): StockStatus {
  const stock = totalStock(product);
  if (stock === null) return { label: 'Disponibilité à confirmer en boutique', tone: 'neutral' };
  if (stock === 0) return { label: 'Rupture de stock', tone: 'out' };
  if (stock <= LOW_STOCK_THRESHOLD) {
    return { label: `Stock faible : plus que ${stock} pièce${stock > 1 ? 's' : ''}`, tone: 'low' };
  }
  return { label: 'En stock', tone: 'ok' };
}
