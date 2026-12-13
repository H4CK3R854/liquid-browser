import './styles/global.css';
import './styles/liquid-glass.css';
import './styles/animations.css';

import { api, listen, type Settings } from './api';
import {
  state, activeTab, tabById, uid, resolveInput, hostOf, defaultTitle, type Kind, type Tab,
} from './state';
import { syncTabs } from './components/TabBar';
import { initAddressBar, updateAddress, focusAddress } from './components/AddressBar';
import { mountView } from './components/Pages';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const page = $('page');
let cleanup: (() => void) | null = null;

/* ------------------------------------------------------------------ */
/* Rendu de l'interface                                               */
/* ------------------------------------------------------------------ */
function refreshChrome(): void {
  syncTabs({ select: (id) => void activate(id), close: (id) => void closeTab(id) });
  const t = activeTab();
  updateAddress(t);
  $('progress').classList.toggle('on', !!t?.loading);
  const isWeb = t?.kind === 'web';
  for (const id of ['btn-back', 'btn-forward', 'btn-reload']) $<HTMLButtonElement>(id).disabled = !isWeb;
  const star = $<HTMLButtonElement>('btn-bookmark');
  star.disabled = !isWeb;
  star.classList.toggle('active', !!t && isWeb && state.bookmarks.has(t.url));
  document.title = t ? `${t.title} — Liquid Browser` : 'Liquid Browser';
}

function applyTheme(): void {
  document.documentElement.dataset.theme = state.settings.theme === 'light' ? 'light' : 'dark';
}

function showView(t: Tab): void {
  cleanup?.();
  cleanup = mountView(t.kind, page, {
    navigate: (url) => void navigate(url),
    open: (k) => void openInternal(k),
    onSettings: (s) => void saveSettings(s),
  });
}
function clearView(): void {
  cleanup?.();
  cleanup = null;
  page.innerHTML = '';
}

/* ------------------------------------------------------------------ */
/* Gestion des onglets                                                */
/* ------------------------------------------------------------------ */
async function openTab(kind: Kind = 'newtab', url = ''): Promise<void> {
  const t: Tab = {
    id: uid(), kind, url,
    title: kind === 'web' ? hostOf(url) || url : defaultTitle(kind),
    loading: false, live: false, lastUsed: Date.now(),
  };
  state.tabs.push(t);
  await activate(t.id);
}

/** Ouvre (ou réactive) une page interne : un seul onglet Paramètres / Historique / Favoris. */
async function openInternal(kind: Kind): Promise<void> {
  const existing = state.tabs.find((t) => t.kind === kind);
  if (existing) await activate(existing.id);
  else await openTab(kind);
}

async function activate(id: string): Promise<void> {
  const t = tabById(id);
  if (!t) return;
  state.activeId = id;
  t.lastUsed = Date.now();
  try {
    if (t.kind === 'web') {
      if (!t.live) { await api.createTab(id, t.url); t.live = true; } // création, ou réveil d'un onglet en veille
      await api.switchTab(id);
      clearView();
    } else {
      await api.switchTab(null); // on masque toutes les webviews : la page interne devient visible
      showView(t);
    }
  } catch (err) {
    console.error('activation impossible', err);
  }
  refreshChrome();
  await enforceLiveLimit();
}

async function closeTab(id: string): Promise<void> {
  const i = state.tabs.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [t] = state.tabs.splice(i, 1);
  if (t.live) await api.closeTab(id).catch(() => {});
  if (state.tabs.length === 0) return void (await openTab('newtab'));
  if (state.activeId === id) await activate(state.tabs[Math.min(i, state.tabs.length - 1)].id);
  else refreshChrome();
}

/** Gestion mémoire : au-delà du maximum, on détruit les webviews des onglets les moins récents. */
async function enforceLiveLimit(): Promise<void> {
  const max = Math.max(2, state.settings.max_live_tabs);
  const live = state.tabs.filter((t) => t.live);
  let over = live.length - max;
  const candidates = live.filter((t) => t.id !== state.activeId).sort((a, b) => a.lastUsed - b.lastUsed);
  for (const t of candidates) {
    if (over-- <= 0) break;
    await api.closeTab(t.id).catch(() => {});
    t.live = false;
    t.loading = false;
  }
  refreshChrome();
}

/* ------------------------------------------------------------------ */
/* Navigation                                                         */
/* ------------------------------------------------------------------ */
async function navigate(raw: string): Promise<void> {
  const url = resolveInput(raw);
  if (!url) return;
  const t = activeTab();
  if (!t) return void (await openTab('web', url));
  t.url = url;
  t.title = hostOf(url) || url;
  t.loading = true;
  if (t.kind !== 'web') {            // page interne -> page web : on crée la webview
    t.kind = 'web';
    t.live = false;
    await activate(t.id);
  } else if (!t.live) {
    await activate(t.id);
  } else {
    await api.navigate(t.id, url).catch(console.error);
    refreshChrome();
  }
}

async function toggleBookmark(): Promise<void> {
  const t = activeTab();
  if (!t || t.kind !== 'web') return;
  const added = await api.toggleBookmark(t.url, t.title);
  if (added) state.bookmarks.add(t.url); else state.bookmarks.delete(t.url);
  refreshChrome();
}

async function saveSettings(s: Settings): Promise<void> {
  state.settings = s;
  applyTheme();
  await api.setSettings(s).catch(console.error);
  await enforceLiveLimit();
}

/* ------------------------------------------------------------------ */
/* Câblage                                                            */
/* ------------------------------------------------------------------ */
function wire(): void {
  initAddressBar((raw) => void navigate(raw), refreshChrome);
  $('btn-newtab').onclick = () => void openTab('newtab');
  $('btn-back').onclick = () => { const t = activeTab(); if (t?.live) void api.back(t.id); };
  $('btn-forward').onclick = () => { const t = activeTab(); if (t?.live) void api.forward(t.id); };
  $('btn-reload').onclick = () => { const t = activeTab(); if (t?.live) void api.reload(t.id); };
  $('btn-bookmark').onclick = () => void toggleBookmark();
  $('btn-downloads').onclick = () => void api.openDownloads();
  $('btn-settings').onclick = () => void openInternal('settings');
  $('win-min').onclick = () => void api.winMinimize();
  $('win-max').onclick = () => void api.winToggleMaximize();
  $('win-close').onclick = () => void api.winClose();

  // Raccourcis : actifs quand le focus est dans l'interface (une page web a son propre focus).
  window.addEventListener('keydown', (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (ctrl && k === 't') { e.preventDefault(); void openTab('newtab'); }
    else if (ctrl && k === 'w') { e.preventDefault(); if (state.activeId) void closeTab(state.activeId); }
    else if (ctrl && k === 'l') { e.preventDefault(); focusAddress(); }
    else if (ctrl && k === 'h') { e.preventDefault(); void openInternal('history'); }
    else if (ctrl && k === 'b') { e.preventDefault(); void openInternal('bookmarks'); }
    else if ((ctrl && k === 'r') || e.key === 'F5') { e.preventDefault(); $('btn-reload').click(); }
    else if (e.altKey && e.key === 'ArrowLeft') $('btn-back').click();
    else if (e.altKey && e.key === 'ArrowRight') $('btn-forward').click();
  });

  // Événements émis par le backend Rust pour chaque webview d'onglet.
  void listen<{ id: string; url: string }>('tab-navigated', (e) => {
    const t = tabById(e.payload.id);
    if (!t || t.url === e.payload.url) return;
    t.url = e.payload.url;
    refreshChrome();
  });
  void listen<{ id: string; title: string }>('tab-title', (e) => {
    const t = tabById(e.payload.id);
    if (!t) return;
    t.title = e.payload.title || hostOf(t.url) || t.url;
    void api.addHistory(t.url, t.title).catch(() => {});
    refreshChrome();
  });
  void listen<{ id: string; loading: boolean; url: string }>('tab-loading', (e) => {
    const t = tabById(e.payload.id);
    if (!t) return;
    t.loading = e.payload.loading;
    t.url = e.payload.url;
    if (!t.loading) void api.addHistory(t.url, t.title).catch(() => {});
    refreshChrome();
  });
}

async function boot(): Promise<void> {
  try { state.settings = { ...state.settings, ...(await api.getSettings()) }; } catch (e) { console.error(e); }
  applyTheme();
  try { (await api.getBookmarks()).forEach((b) => state.bookmarks.add(b.url)); } catch (e) { console.error(e); }
  wire();
  await openTab('newtab');
}
void boot();
