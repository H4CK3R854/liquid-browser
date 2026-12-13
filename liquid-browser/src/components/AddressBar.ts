import type { Tab } from '../state';

const input = document.getElementById('address') as HTMLInputElement;
const wrap = document.getElementById('address-wrap') as HTMLElement;
const icon = document.getElementById('sec-icon') as HTMLElement;

export function initAddressBar(onSubmit: (raw: string) => void, onCancel: () => void): void {
  input.addEventListener('focus', () => input.select());
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { onSubmit(input.value); input.blur(); }
    else if (e.key === 'Escape') { onCancel(); input.blur(); }
  });
  wrap.addEventListener('pointerdown', (e) => { if (e.target !== input) { e.preventDefault(); input.focus(); } });
}

export function focusAddress(): void { input.focus(); }

export function updateAddress(t: Tab | undefined): void {
  const isWeb = t?.kind === 'web';
  if (document.activeElement !== input) input.value = isWeb ? t!.url : '';
  const secure = isWeb && t!.url.startsWith('https://');
  icon.classList.toggle('secure', secure);
  icon.classList.toggle('insecure', isWeb && !secure);
  icon.classList.toggle('internal', !isWeb);
  icon.title = !isWeb ? 'Recherche' : secure ? 'Connexion sécurisée (HTTPS)' : 'Connexion non sécurisée';
}
