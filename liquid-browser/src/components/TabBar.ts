import { state, faviconOf, type Kind, type Tab } from '../state';

const GLYPH: Record<Kind, string> = { web: '', newtab: '✦', settings: '⚙', history: '◷', bookmarks: '★' };

interface Handlers {
  select: (id: string) => void;
  close: (id: string) => void;
}

const host = document.getElementById('tabs') as HTMLElement;
const nodes = new Map<string, HTMLElement>();

function create(t: Tab, h: Handlers): HTMLElement {
  const n = document.createElement('div');
  n.className = 'tab enter';
  n.setAttribute('role', 'tab');
  n.innerHTML = `
    <span class="tab-icon"><span class="glyph"></span><img alt="" draggable="false" /><i class="spinner"></i></span>
    <span class="tab-title"></span>
    <button class="tab-close" aria-label="Fermer l'onglet" tabindex="-1">
      <svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>
    </button>`;
  n.addEventListener('pointerdown', (e) => {
    if (e.button === 1) { e.preventDefault(); h.close(t.id); }          // clic molette = fermer
    else if (e.button === 0 && !(e.target as HTMLElement).closest('.tab-close')) h.select(t.id);
  });
  n.querySelector('.tab-close')!.addEventListener('click', (e) => { e.stopPropagation(); h.close(t.id); });
  n.addEventListener('animationend', () => n.classList.remove('enter'), { once: true });
  return n;
}

function update(n: HTMLElement, t: Tab): void {
  n.classList.toggle('active', t.id === state.activeId);
  n.classList.toggle('loading', t.loading);
  n.classList.toggle('sleeping', t.kind === 'web' && !t.live);
  n.setAttribute('aria-selected', String(t.id === state.activeId));
  const title = n.querySelector('.tab-title') as HTMLElement;
  if (title.textContent !== t.title) title.textContent = t.title;
  n.title = t.title;
  (n.querySelector('.glyph') as HTMLElement).textContent = GLYPH[t.kind];
  const img = n.querySelector('img') as HTMLImageElement;
  const src = t.kind === 'web' ? faviconOf(t.url) : '';
  n.classList.toggle('has-favicon', !!src);
  if (src && img.dataset.src !== src) { img.dataset.src = src; img.src = src; }
  img.onerror = () => n.classList.remove('has-favicon');
}

/** Synchronisation « keyed » : on ne reconstruit pas tout, donc les animations ne se rejouent pas. */
export function syncTabs(h: Handlers): void {
  for (const t of state.tabs) {
    let n = nodes.get(t.id);
    if (!n) { n = create(t, h); nodes.set(t.id, n); host.appendChild(n); }
    update(n, t);
  }
  for (const [id, n] of nodes) {
    if (state.tabs.some((t) => t.id === id)) continue;
    nodes.delete(id);
    n.classList.add('closing');
    n.addEventListener('animationend', () => n.remove(), { once: true });
    setTimeout(() => n.remove(), 300); // filet de sécurité si l'animation est désactivée
  }
}
