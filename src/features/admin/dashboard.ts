import { z } from 'zod';

import { CATEGORY_LABELS, PRODUCT_CATEGORIES, type ProductCategory } from '@/types/product';

/** Postgres counts (bigint) and sums (numeric) may arrive as numbers or strings. */
const count = z.coerce.number().int().min(0).catch(0);
const amount = z.coerce.number().min(0).catch(0);

const categoryRowSchema = z.object({
  category: z.string(),
  products: count,
  stock: count,
});

const topTriedSchema = z.object({
  product_id: z.string(),
  name: z.string(),
  tries: count,
});

/** US17 : contenu renvoyé par la fonction SQL public.admin_dashboard_stats(). */
const dashboardSchema = z.object({
  active_products: count,
  inactive_products: count,
  tryable_products: count,
  total_stock: count,
  out_of_stock_variants: count,
  low_stock_variants: count,
  stock_value: amount,
  by_category: z.array(categoryRowSchema).catch([]),
  top_tried: z.array(topTriedSchema).catch([]),
});

export interface CategoryStat {
  category: ProductCategory;
  label: string;
  products: number;
  stock: number;
  /** Share of the largest category (0..1), for the bar length. */
  ratio: number;
}

export interface TopTried {
  productId: string;
  name: string;
  tries: number;
  ratio: number;
}

export interface DashboardStats {
  activeProducts: number;
  inactiveProducts: number;
  tryableProducts: number;
  totalStock: number;
  outOfStockVariants: number;
  lowStockVariants: number;
  stockValue: number;
  categories: CategoryStat[];
  topTried: TopTried[];
}

/** Every category appears, in the app's order, even when it has no product yet. */
export function categoryBreakdown(
  rows: readonly { category: string; products: number; stock: number }[]
): CategoryStat[] {
  const byCategory = new Map(rows.map((row) => [row.category, row]));
  const max = Math.max(1, ...rows.map((row) => row.products));
  return PRODUCT_CATEGORIES.map((category) => {
    const row = byCategory.get(category);
    const products = row?.products ?? 0;
    return {
      category,
      label: CATEGORY_LABELS[category],
      products,
      stock: row?.stock ?? 0,
      ratio: products / max,
    };
  });
}

/** Validates the RPC answer and turns it into display-ready values. */
export function parseDashboardStats(data: unknown): DashboardStats {
  const parsed = dashboardSchema.safeParse(data);
  if (!parsed.success) throw new Error('Statistiques illisibles.');
  const stats = parsed.data;
  const topTried = [...stats.top_tried].sort((a, b) => b.tries - a.tries).slice(0, 5);
  const maxTries = Math.max(1, ...topTried.map((item) => item.tries));
  return {
    activeProducts: stats.active_products,
    inactiveProducts: stats.inactive_products,
    tryableProducts: stats.tryable_products,
    totalStock: stats.total_stock,
    outOfStockVariants: stats.out_of_stock_variants,
    lowStockVariants: stats.low_stock_variants,
    stockValue: stats.stock_value,
    categories: categoryBreakdown(stats.by_category),
    topTried: topTried.map((item) => ({
      productId: item.product_id,
      name: item.name,
      tries: item.tries,
      ratio: item.tries / maxTries,
    })),
  };
}

export function plural(value: number, singular: string, pluralForm = `${singular}s`): string {
  return `${value} ${value > 1 ? pluralForm : singular}`;
}
