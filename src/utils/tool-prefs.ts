import { useEffect, useState } from 'react';

/**
 * Favoritas e recentes ficam só no localStorage deste navegador: nada é enviado
 * para servidor. Se o armazenamento estiver bloqueado (aba anônima, por exemplo),
 * as listas simplesmente ficam vazias.
 */
export const FAVORITES_KEY = 'lt-favorites';
export const RECENTS_KEY = 'lt-recents';
export const MAX_RECENTS = 6;
const EVENT = 'local-toolkit:prefs';

export function readList(key: string): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // armazenamento indisponível: segue sem guardar
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

/** Coloca a ferramenta no topo das recentes, sem repetir e com limite de tamanho. */
export function pushRecent(list: string[], id: string, max = MAX_RECENTS): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

export function toggleInList(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function addRecent(id: string): void {
  writeList(RECENTS_KEY, pushRecent(readList(RECENTS_KEY), id));
}

export function toggleFavorite(id: string): void {
  writeList(FAVORITES_KEY, toggleInList(readList(FAVORITES_KEY), id));
}

export function clearRecents(): void {
  writeList(RECENTS_KEY, []);
}

/** Listas atualizadas em todos os componentes (e em outras abas abertas). */
export function useToolPrefs(): { favorites: string[]; recents: string[] } {
  const [state, setState] = useState(() => ({ favorites: [] as string[], recents: [] as string[] }));
  useEffect(() => {
    const sync = () => setState({ favorites: readList(FAVORITES_KEY), recents: readList(RECENTS_KEY) });
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return state;
}
