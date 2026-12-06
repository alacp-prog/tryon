import { z } from 'zod';

/** Upper bound so a corrupted value can't blow up the catalog request (US09). */
export const MAX_FAVORITES = 200;

const storedIdsSchema = z.array(z.string().trim().min(1).max(64));

/** Reads the JSON stored on the phone; anything unreadable counts as « no favorites ». */
export function parseFavoriteIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = storedIdsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? [...new Set(parsed.data)].slice(0, MAX_FAVORITES) : [];
  } catch {
    return [];
  }
}

export function serializeFavoriteIds(ids: readonly string[]): string {
  return JSON.stringify(ids.slice(0, MAX_FAVORITES));
}

/** Adds or removes a product, most recent first, without mutating the list. */
export function toggleFavoriteId(ids: readonly string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((value) => value !== id);
  return [id, ...ids].slice(0, MAX_FAVORITES);
}
