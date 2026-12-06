import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type TryOnMode = 'live' | 'photo';

/**
 * US17 : enregistre un essai réel (premier placement du vêtement) pour les statistiques.
 * Ne bloque jamais l'interface et n'échoue jamais : une statistique perdue n'est pas grave.
 */
export async function logTryOnEvent(productId: string, mode: TryOnMode): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await getSupabase().from('tryon_events').insert({ product_id: productId, mode });
  } catch {
    // Ignored on purpose: network errors must not disturb the try-on.
  }
}
