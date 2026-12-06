import { z } from 'zod';

export const PRODUCT_CATEGORIES = ['haut', 'bas', 'robe', 'veste', 'accessoire'] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  haut: 'Haut',
  bas: 'Bas',
  robe: 'Robe',
  veste: 'Veste',
  accessoire: 'Accessoire',
};

/** Normalized (0..1) point on an image, as seen on screen. */
export interface NormalizedPoint {
  x: number;
  y: number;
}

/**
 * US10 : partie du corps sur laquelle le vêtement s'ajuste.
 * shoulders → épaules (haut, robe, veste) · hips → hanches (bas) · head → oreilles (accessoire).
 */
export const ANCHOR_KINDS = ['shoulders', 'hips', 'head'] as const;
export type AnchorKind = (typeof ANCHOR_KINDS)[number];

export interface TryOnImage {
  productId: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  /** US10 : épaules, hanches ou tête. */
  anchorKind: AnchorKind;
  /**
   * Point A (à gauche de l'écran) et point B (à droite), normalisés 0..1.
   * Les noms viennent des colonnes historiques anchor_*_shoulder_* : selon anchorKind,
   * ce sont les épaules, les hanches ou les oreilles.
   */
  leftShoulder: NormalizedPoint;
  rightShoulder: NormalizedPoint;
  /** US19 : photo d'origine du détourage automatique (sert à la correction US20), sinon null. */
  sourceImageUrl: string | null;
}

/** US15 : tailles proposées, dans l'ordre d'affichage. TU = taille unique. */
export const PRODUCT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'TU'] as const;
export type ProductSize = (typeof PRODUCT_SIZES)[number];

/** US15 : couleurs proposées par défaut (le responsable peut en saisir d'autres). */
export const PRESET_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Noir', hex: '#111111' },
  { name: 'Blanc', hex: '#F5F5F5' },
  { name: 'Gris', hex: '#8E8E93' },
  { name: 'Beige', hex: '#D8C3A5' },
  { name: 'Bleu', hex: '#2F5DA8' },
  { name: 'Rouge', hex: '#C62828' },
  { name: 'Vert', hex: '#2E7D32' },
  { name: 'Rose', hex: '#E91E8C' },
  { name: 'Jaune', hex: '#F2C230' },
  { name: 'Marron', hex: '#6D4C41' },
];

export function colorHex(name: string): string | null {
  const preset = PRESET_COLORS.find((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  return preset?.hex ?? null;
}

/** US15 + US16 : une déclinaison couleur × taille et son stock réel. */
export interface ProductVariant {
  id: string;
  productId: string;
  color: string;
  size: ProductSize;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  category: ProductCategory;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  tryOnImage: TryOnImage | null;
  variants: ProductVariant[];
}

/** Stock total, ou null si le produit n'a pas encore de variantes. */
export function totalStock(product: Product): number | null {
  if (product.variants.length === 0) return null;
  return product.variants.reduce((sum, v) => sum + v.stock, 0);
}

export function availableColors(product: Product): string[] {
  return [...new Set(product.variants.filter((v) => v.stock > 0).map((v) => v.color))];
}

export function availableSizes(product: Product): ProductSize[] {
  const sizes = new Set(product.variants.filter((v) => v.stock > 0).map((v) => v.size));
  return PRODUCT_SIZES.filter((s) => sizes.has(s));
}

export const LOW_STOCK_THRESHOLD = 3;

/** US16 : quantité en stock saisie par le responsable (champ texte). */
export const stockSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Le stock doit être un nombre entier positif.')
  .transform(Number)
  .pipe(z.number().max(100000, 'Le stock est trop élevé.'));

/** US15 : ajout d'une variante. Un stock vide vaut 0. */
export const variantFormSchema = z.object({
  color: z
    .string()
    .trim()
    .min(1, 'Choisissez ou saisissez une couleur.')
    .max(40, 'Le nom de couleur est trop long (40 max).'),
  size: z.enum(PRODUCT_SIZES, { error: 'Choisissez une taille.' }),
  stock: z
    .string()
    .transform((value) => (value.trim() === '' ? '0' : value))
    .pipe(stockSchema),
});

export type VariantFormValues = z.output<typeof variantFormSchema>;

/** Form validation for US12 (ajout produit). Price comes from a text input. */
export const productFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères.')
    .max(120, 'Le nom ne doit pas dépasser 120 caractères.'),
  description: z.string().trim().max(2000, 'La description est trop longue (2000 max).'),
  price: z
    .string()
    .trim()
    .min(1, 'Le prix est obligatoire.')
    .transform((value) => Number(value.replace(',', '.')))
    .pipe(
      z
        .number({ error: 'Le prix doit être un nombre.' })
        .min(0, 'Le prix ne peut pas être négatif.')
        .max(100000, 'Le prix est trop élevé.')
    ),
  category: z.enum(PRODUCT_CATEGORIES, { error: 'Choisissez une catégorie.' }),
});

export type ProductFormInput = z.input<typeof productFormSchema>;
export type ProductFormValues = z.output<typeof productFormSchema>;

export const loginSchema = z.object({
  email: z.email('Adresse e-mail invalide.').trim(),
  password: z.string().min(6, 'Le mot de passe doit contenir au moins 6 caractères.'),
});

export type LoginValues = z.infer<typeof loginSchema>;

/** Constraints for the try-on PNG imported in US18. */
export const TRYON_IMAGE_RULES = {
  minWidth: 300,
  minHeight: 300,
  maxBytes: 5 * 1024 * 1024,
} as const;

export const anchorsSchema = z
  .object({
    leftShoulder: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
    rightShoulder: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  })
  .refine((a) => a.leftShoulder.x < a.rightShoulder.x, {
    message: 'Le point gauche doit être à gauche du point droit.',
  });

/** Returns the first validation message of a zod error, for display in forms. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Données invalides.';
}
