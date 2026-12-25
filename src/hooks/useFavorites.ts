import { useCallback, useEffect, useState } from 'react';
import { isValidModuleId } from '../config/moduleRegistry';
import { DEFAULT_FAVORITES, MAX_FAVORITES } from '../config/navigation';
import type { ModuleId } from '../types/milvita';

const FAVORITES_STORAGE_KEY = 'milvita_nav_favorites_v2';
const FAVORITES_SYNC_EVENT = 'milvita:favorites-updated';

function readFavorites(): ModuleId[] {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_FAVORITES.slice(0, MAX_FAVORITES);
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return DEFAULT_FAVORITES.slice(0, MAX_FAVORITES);
    }
    const seen = new Set<ModuleId>();
    const valid: ModuleId[] = [];
    for (const entry of parsed) {
      if (typeof entry === 'string' && isValidModuleId(entry) && !seen.has(entry)) {
        seen.add(entry);
        valid.push(entry);
        if (valid.length >= MAX_FAVORITES) break;
      }
    }
    return valid;
  } catch {
    return DEFAULT_FAVORITES.slice(0, MAX_FAVORITES);
  }
}

function writeFavorites(items: ModuleId[]): void {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_FAVORITES)));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ModuleId[]>(FAVORITES_SYNC_EVENT, { detail: items }));
  }
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<ModuleId[]>(readFavorites);

  useEffect(() => {
    const onSync = (e: Event) => {
      const custom = e as CustomEvent<ModuleId[]>;
      if (Array.isArray(custom.detail)) {
        setFavorites(custom.detail);
      }
    };
    window.addEventListener(FAVORITES_SYNC_EVENT, onSync);
    return () => window.removeEventListener(FAVORITES_SYNC_EVENT, onSync);
  }, []);

  const isFavorite = useCallback(
    (id: ModuleId) => favorites.includes(id),
    [favorites]
  );

  const addFavorite = useCallback((id: ModuleId): boolean => {
    const current = readFavorites();
    if (current.includes(id)) return true;
    if (current.length >= MAX_FAVORITES) return false;
    const next = [...current, id];
    setFavorites(next);
    writeFavorites(next);
    return true;
  }, []);

  const removeFavorite = useCallback((id: ModuleId) => {
    const current = readFavorites();
    const next = current.filter((item) => item !== id);
    setFavorites(next);
    writeFavorites(next);
  }, []);

  const toggleFavorite = useCallback((id: ModuleId): boolean => {
    const current = readFavorites();
    if (current.includes(id)) {
      const next = current.filter((item) => item !== id);
      setFavorites(next);
      writeFavorites(next);
      return true;
    }
    if (current.length >= MAX_FAVORITES) {
      return false;
    }
    const next = [...current, id];
    setFavorites(next);
    writeFavorites(next);
    return true;
  }, []);

  const moveFavorite = useCallback((id: ModuleId, direction: 'UP' | 'DOWN') => {
    const current = readFavorites();
    const index = current.indexOf(id);
    if (index === -1) return;
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= current.length) return;
    const next = [...current];
    const [removed] = next.splice(index, 1);
    next.splice(targetIndex, 0, removed);
    setFavorites(next);
    writeFavorites(next);
  }, []);

  const resetFavorites = useCallback(() => {
    const next = DEFAULT_FAVORITES.slice(0, MAX_FAVORITES);
    setFavorites(next);
    writeFavorites(next);
  }, []);

  return {
    favorites,
    maxFavorites: MAX_FAVORITES,
    canAddMore: favorites.length < MAX_FAVORITES,
    isFavorite,
    addFavorite,
    removeFavorite,
    toggleFavorite,
    moveFavorite,
    resetFavorites,
  };
}
