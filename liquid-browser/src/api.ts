import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export interface Settings {
  search_engine: string;
  theme: string;
  max_live_tabs: number;
}
export interface Entry {
  url: string;
  title: string;
  ts: number;
}

/** Fine couche typée au-dessus des commandes Rust (src-tauri/src/*.rs). */
export const api = {
  createTab: (id: string, url: string) => invoke<void>('create_tab', { id, url }),
  switchTab: (id: string | null) => invoke<void>('switch_tab', { id }),
  closeTab: (id: string) => invoke<void>('close_tab', { id }),
  navigate: (id: string, url: string) => invoke<void>('navigate', { id, url }),
  back: (id: string) => invoke<void>('go_back', { id }),
  forward: (id: string) => invoke<void>('go_forward', { id }),
  reload: (id: string) => invoke<void>('reload', { id }),

  getSettings: () => invoke<Settings>('get_settings'),
  setSettings: (settings: Settings) => invoke<void>('set_settings', { settings }),

  addHistory: (url: string, title: string) => invoke<void>('add_history', { url, title, ts: Date.now() }),
  getHistory: () => invoke<Entry[]>('get_history'),
  clearHistory: () => invoke<void>('clear_history'),
  getBookmarks: () => invoke<Entry[]>('get_bookmarks'),
  toggleBookmark: (url: string, title: string) => invoke<boolean>('toggle_bookmark', { url, title }),
  removeBookmark: (url: string) => invoke<void>('remove_bookmark', { url }),

  openDownloads: () => invoke<void>('open_downloads'),
  winMinimize: () => invoke<void>('win_minimize'),
  winToggleMaximize: () => invoke<void>('win_toggle_maximize'),
  winClose: () => invoke<void>('win_close'),
};

export { listen };
