import { parseFavoriteIds, serializeFavoriteIds } from '@/features/catalog/favorites';
import { isNativeModuleAvailable } from '@/lib/native-modules';

const STORAGE_KEY = 'tryon.favorites.v1';

/** US09 : favoris du client, gardés sur le téléphone (pas de compte client). */
export interface FavoritesStorage {
  /** False when favorites only live in memory (binary without ExpoSQLite). */
  isPersistent: boolean;
  load: () => Promise<string[]>;
  save: (ids: readonly string[]) => Promise<void>;
}

function createMemoryFavoritesStorage(): FavoritesStorage {
  let stored: string[] = [];
  return {
    isPersistent: false,
    load: async () => stored,
    save: async (ids) => {
      stored = [...ids];
    },
  };
}

export function createFavoritesStorage(): FavoritesStorage {
  if (!isNativeModuleAvailable('sqlite')) return createMemoryFavoritesStorage();

  // Loaded lazily: importing it in a binary without ExpoSQLite crashes the whole app.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Storage } = require('expo-sqlite/kv-store') as typeof import('expo-sqlite/kv-store');
  return {
    isPersistent: true,
    load: async () => parseFavoriteIds(await Storage.getItemAsync(STORAGE_KEY)),
    save: (ids) => Storage.setItemAsync(STORAGE_KEY, serializeFavoriteIds(ids)),
  };
}
