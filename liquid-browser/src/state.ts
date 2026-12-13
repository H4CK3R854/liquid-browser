import type { Settings } from './api';

export type Kind = 'web' | 'newtab' | 'settings' | 'history' | 'bookmarks';

export interface Tab {
  id: string;
  kind: Kind;
  url: string;
  title: string;
  loading: boolean;
  /** true = une webview native existe pour cet onglet ; false = onglet « en veille » (économie de RAM). */
  live: boolean;
  lastUsed: number;
}

export const state = {
  tabs: [] as Tab[],
  activeId: null as string | null,
  settings: { search_engine: 'google', theme: 'dark', max_live_tabs: 6 } as Settings,
  bookmarks: new Set<string>(),
};

export const activeTab = (): Tab | undefined => state.tabs.find((t) => t.id === state.activeId);
export const tabById = (id: string): Tab | undefined => state.tabs.find((t) => t.id === id);
export const uid = (): string => Math.random().toString(36).slice(2, 10);

const TITLES: Record<Kind, string> = {
  web: 'Chargement…',
  newtab: 'Nouvel onglet',
  settings: 'Paramètres',
  history: 'Historique',
  bookmarks: 'Favoris',
};
export const defaultTitle = (k: Kind): string => TITLES[k];

const SEARCH: Record<string, string> = {
  google: 'https://www.google.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  bing: 'https://www.bing.com/search?q=',
};

/** Transforme ce que l'utilisateur tape en URL : adresse directe, ou recherche sinon. */
export function resolveInput(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  const noSpace = !/\s/.test(v);
  const isLocal = /^localhost(:\d+)?(\/|$)/i.test(v) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(v);
  const isDomain = /^[^\s/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(v);
  if (noSpace && (isLocal || isDomain)) return (isLocal ? 'http://' : 'https://') + v;
  return (SEARCH[state.settings.search_engine] ?? SEARCH.google) + encodeURIComponent(v);
}

export const hostOf = (u: string): string => {
  try {
    return new URL(u).hostname;
  } catch {
    return '';
  }
};
export const faviconOf = (u: string): string =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostOf(u))}&sz=64`;

export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
