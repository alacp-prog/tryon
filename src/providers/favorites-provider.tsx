import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { toggleFavoriteId } from '@/features/catalog/favorites';
import { OUTDATED_BUILD_MESSAGE } from '@/lib/native-modules';
import { createFavoritesStorage } from '@/services/favorites-storage';

interface FavoritesContextValue {
  ids: string[];
  isReady: boolean;
  isFavorite: (productId: string) => boolean;
  toggle: (productId: string) => void;
  /** Shown to the client when favorites can't be kept on the phone. */
  warning: string | null;
}

const storage = createFavoritesStorage();

const NOT_PERSISTENT_WARNING = `Vos favoris seront perdus à la fermeture de l’application. ${OUTDATED_BUILD_MESSAGE}`;
const SAVE_FAILED_WARNING = 'Vos favoris n’ont pas pu être enregistrés sur le téléphone.';

const FavoritesContext = createContext<FavoritesContextValue>({
  ids: [],
  isReady: false,
  isFavorite: () => false,
  toggle: () => undefined,
  warning: null,
});

interface FavoritesState {
  ids: string[];
  isReady: boolean;
}

/** US09 : favoris locaux (expo-sqlite kv-store), sans compte client. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FavoritesState>({ ids: [], isReady: false });
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let isMounted = true;
    storage
      .load()
      .then((ids) => isMounted && setState({ ids, isReady: true }))
      .catch(() => isMounted && setState({ ids: [], isReady: true }));
    return () => {
      isMounted = false;
    };
  }, []);

  // Persist after every change (once the stored list has been read).
  useEffect(() => {
    if (!state.isReady) return;
    storage
      .save(state.ids)
      .then(() => setSaveFailed(false))
      .catch(() => setSaveFailed(true));
  }, [state]);

  const toggle = useCallback((productId: string) => {
    setState((current) => ({ ...current, ids: toggleFavoriteId(current.ids, productId) }));
  }, []);

  const value = useMemo<FavoritesContextValue>(() => {
    const set = new Set(state.ids);
    return {
      ids: state.ids,
      isReady: state.isReady,
      isFavorite: (productId) => set.has(productId),
      toggle,
      warning: !storage.isPersistent
        ? NOT_PERSISTENT_WARNING
        : saveFailed
          ? SAVE_FAILED_WARNING
          : null,
    };
  }, [state, toggle, saveFailed]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  return useContext(FavoritesContext);
}
