import { parseFavoriteIds, serializeFavoriteIds } from '@/features/catalog/favorites';
import type { FavoritesStorage } from '@/services/favorites-storage';

const STORAGE_KEY = 'tryon.favorites.v1';

/** Web: the browser's localStorage (absent during server rendering). */
export function createFavoritesStorage(): FavoritesStorage {
  const storage = typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  let memory: string[] = [];
  return {
    isPersistent: storage !== null,
    load: async () => (storage ? parseFavoriteIds(storage.getItem(STORAGE_KEY)) : memory),
    save: async (ids) => {
      if (storage) storage.setItem(STORAGE_KEY, serializeFavoriteIds(ids));
      else memory = [...ids];
    },
  };
}
