import { api, type Settings } from '../api';
import { state, esc, faviconOf, hostOf, type Kind } from '../state';

export interface Ctx {
  navigate: (url: string) => void;
  open: (kind: Kind) => void;
  onSettings: (s: Settings) => void;
}

const SHORTCUTS = [
  { name: 'Google', url: 'https://www.google.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Wikipédia', url: 'https://fr.wikipedia.org' },
  { name: 'ChatGPT', url: 'https://chatgpt.com' },
  { name: 'Reddit', url: 'https://www.reddit.com' },
];

/** Monte la page interne demandée et renvoie sa fonction de nettoyage (timers, etc.). */
export function mountView(kind: Kind, root: HTMLElement, ctx: Ctx): () => void {
  root.innerHTML = '';
  const view = document.createElement('section');
  view.className = `view view-${kind}`;
  root.appendChild(view);
  switch (kind) {
    case 'newtab': return newTab(view, ctx);
    case 'settings': settings(view, ctx); break;
    case 'history': void history(view, ctx); break;
    case 'bookmarks': void bookmarks(view, ctx); break;
  }
  return () => {};
}

/* ---------- Nouvel onglet ---------- */
function greeting(h: number): string {
  return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
}

function newTab(view: HTMLElement, ctx: Ctx): () => void {
  view.innerHTML = `
    <div class="nt">
      <div class="nt-clock" id="nt-clock"></div>
      <div class="nt-date" id="nt-date"></div>
      <div class="nt-hello" id="nt-hello"></div>
      <form class="nt-search glass" id="nt-form">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input id="nt-input" type="text" autocomplete="off" spellcheck="false" placeholder="Rechercher sur le web ou saisir une adresse" />
      </form>
      <div class="nt-grid">
        ${SHORTCUTS.map((s, i) => `
          <button class="tile glass" data-url="${s.url}" style="--i:${i}">
            <img src="${faviconOf(s.url)}" alt="" draggable="false" />
            <span>${s.name}</span>
          </button>`).join('')}
      </div>
      <div class="nt-links">
        <button data-open="bookmarks">Favoris</button><span>·</span>
        <button data-open="history">Historique</button><span>·</span>
        <button data-open="settings">Paramètres</button>
      </div>
    </div>`;

  const clock = view.querySelector('#nt-clock') as HTMLElement;
  const date = view.querySelector('#nt-date') as HTMLElement;
  const hello = view.querySelector('#nt-hello') as HTMLElement;
  let timer = 0;
  const tick = () => {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    date.textContent = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    hello.textContent = greeting(now.getHours());
    // Réveil uniquement à la minute suivante : quasi 0 % CPU au repos.
    timer = window.setTimeout(tick, (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 20);
  };
  tick();

  const input = view.querySelector('#nt-input') as HTMLInputElement;
  view.querySelector('#nt-form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    if (input.value.trim()) ctx.navigate(input.value);
  });
  view.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const tile = el.closest<HTMLElement>('[data-url]');
    if (tile) return ctx.navigate(tile.dataset.url!);
    const open = el.closest<HTMLElement>('[data-open]');
    if (open) ctx.open(open.dataset.open as Kind);
  });
  queueMicrotask(() => input.focus());
  return () => window.clearTimeout(timer);
}

/* ---------- Paramètres ---------- */
function settings(view: HTMLElement, ctx: Ctx): void {
  const s = state.settings;
  view.innerHTML = `
    <div class="panel">
      <h1>Paramètres</h1>
      <div class="card glass">
        <label class="row-set"><div><b>Moteur de recherche</b><small>Utilisé quand vous tapez autre chose qu'une adresse.</small></div>
          <select id="set-engine">
            <option value="google">Google</option><option value="duckduckgo">DuckDuckGo</option><option value="bing">Bing</option>
          </select></label>
        <label class="row-set"><div><b>Thème</b><small>Sombre par défaut ; le thème clair est disponible.</small></div>
          <select id="set-theme"><option value="dark">Sombre</option><option value="light">Clair</option></select></label>
        <label class="row-set"><div><b>Onglets actifs maximum</b><small>Au-delà, les onglets les plus anciens sont mis en veille (RAM libérée, rechargés au retour).</small></div>
          <input id="set-live" type="number" min="2" max="30" /></label>
      </div>
      <div class="card glass">
        <div class="row-set"><div><b>Données</b><small>Stockées localement sur cet ordinateur.</small></div>
          <div class="btns">
            <button class="btn" data-open="bookmarks">Favoris</button>
            <button class="btn" data-open="history">Historique</button>
            <button class="btn danger" id="clear-hist">Effacer l'historique</button>
          </div></div>
      </div>
      <p class="about">Liquid Browser 0.1.0 — MVP</p>
    </div>`;
  const engine = view.querySelector('#set-engine') as HTMLSelectElement;
  const theme = view.querySelector('#set-theme') as HTMLSelectElement;
  const live = view.querySelector('#set-live') as HTMLInputElement;
  engine.value = s.search_engine; theme.value = s.theme; live.value = String(s.max_live_tabs);
  const push = () => ctx.onSettings({
    search_engine: engine.value,
    theme: theme.value,
    max_live_tabs: Math.min(30, Math.max(2, Number(live.value) || 6)),
  });
  [engine, theme, live].forEach((el) => el.addEventListener('change', push));
  view.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const open = el.closest<HTMLElement>('[data-open]');
    if (open) return ctx.open(open.dataset.open as Kind);
    if (el.id === 'clear-hist') {
      await api.clearHistory();
      el.textContent = 'Historique effacé ✓';
    }
  });
}

/* ---------- Historique / Favoris ---------- */
const row = (url: string, title: string, meta: string, extra = '') => `
  <div class="item">
    <button class="item-main" data-url="${esc(url)}">
      <img src="${faviconOf(url)}" alt="" draggable="false" />
      <span class="item-text"><b>${esc(title || hostOf(url) || url)}</b><small>${esc(url)}</small></span>
      <span class="item-meta">${esc(meta)}</span>
    </button>${extra}
  </div>`;

async function history(view: HTMLElement, ctx: Ctx): Promise<void> {
  view.innerHTML = `<div class="panel"><h1>Historique</h1><div class="card glass list" id="list"><p class="empty">Chargement…</p></div></div>`;
  const list = view.querySelector('#list') as HTMLElement;
  const entries = (await api.getHistory()).slice(0, 300);
  list.innerHTML = entries.length
    ? entries.map((e) => row(e.url, e.title, new Date(e.ts).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))).join('')
    : '<p class="empty">Aucune page visitée pour le moment.</p>';
  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-url]');
    if (b) ctx.navigate(b.dataset.url!);
  });
}

async function bookmarks(view: HTMLElement, ctx: Ctx): Promise<void> {
  view.innerHTML = `<div class="panel"><h1>Favoris</h1><div class="card glass list" id="list"><p class="empty">Chargement…</p></div></div>`;
  const list = view.querySelector('#list') as HTMLElement;
  const paint = (items: { url: string; title: string }[]) => {
    list.innerHTML = items.length
      ? items.map((b) => row(b.url, b.title, '', `<button class="item-x" data-remove="${esc(b.url)}" aria-label="Retirer">×</button>`)).join('')
      : '<p class="empty">Aucun favori. Cliquez sur l\'étoile dans la barre d\'outils pour en ajouter.</p>';
  };
  paint(await api.getBookmarks());
  list.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const rm = el.closest<HTMLElement>('[data-remove]');
    if (rm) {
      await api.removeBookmark(rm.dataset.remove!);
      state.bookmarks.delete(rm.dataset.remove!);
      return paint(await api.getBookmarks());
    }
    const b = el.closest<HTMLElement>('[data-url]');
    if (b) ctx.navigate(b.dataset.url!);
  });
}
