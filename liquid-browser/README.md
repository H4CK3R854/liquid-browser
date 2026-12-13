# Liquid Browser (MVP)

Navigateur Windows écrit en **Rust + Tauri 2**, qui utilise **WebView2** (le moteur d'Edge, déjà présent sur Windows 10/11) pour afficher les sites, avec une interface **Liquid Glass** sombre en TypeScript/Vite. Pas d'Electron : l'application finale pèse quelques Mo et n'embarque pas de Chromium.

> **État honnête du projet** : le code source est complet, mais il a été écrit dans un environnement **sans Rust, sans Windows et sans accès réseau**. Il n'a donc **jamais été compilé ni exécuté**. Attendez-vous à corriger quelques erreurs de compilation au premier lancement (voir « Points à vérifier »).

## Compiler le .exe

### Option A — sur votre PC Windows

Prérequis (une seule fois) :

1. **Rust** : https://rustup.rs (choisir la toolchain `stable-x86_64-pc-windows-msvc`).
2. **Build Tools Visual Studio** avec la charge de travail « Développement Desktop en C++ ».
3. **Node.js 20+** : https://nodejs.org
4. **WebView2 Runtime** : déjà présent sur Windows 11 et Windows 10 à jour.

Puis, dans le dossier du projet :

```powershell
npm install
npm run tauri dev      # mode développement (rechargement à chaud de l'interface)
npm run tauri build    # compilation release + installateur
```

Résultats :

- Exécutable : `src-tauri\target\release\liquid-browser.exe`
- Installateur : `src-tauri\target\release\bundle\nsis\Liquid Browser_0.1.0_x64-setup.exe`
- `.exe` seul, sans installateur : `npm run tauri build -- --no-bundle`

### Option B — sans rien installer (GitHub Actions)

1. Poussez ce dossier dans un dépôt GitHub.
2. Onglet **Actions** → « Build Windows (.exe) » → **Run workflow**.
3. Téléchargez l'artefact `liquid-browser-windows` (~10 min la première fois).

## Architecture

```
src-tauri/src/
  main.rs      fenêtre sans bordure + webview d'interface ("ui"), routage des commandes
  tabs.rs      1 onglet = 1 WebView2 native ; création, affichage, fermeture, navigation
  browser.rs   géométrie (zone d'interface / zone web), contrôles de fenêtre
  history.rs   historique + favoris (JSON atomique dans le dossier de données de l'app)
  settings.rs  paramètres (moteur de recherche, thème, nombre d'onglets actifs)
src/
  main.ts                 contrôleur : onglets, navigation, événements, raccourcis
  state.ts / api.ts       état de l'UI, ponts typés vers les commandes Rust
  components/             TabBar, AddressBar, Pages (nouvel onglet, paramètres, historique, favoris)
  styles/                 liquid-glass.css (matériau + thèmes), global.css, animations.css
```

### Pourquoi une WebView native par onglet ?

Afficher des sites dans des `<iframe>` ne marche pas : Google, YouTube, GitHub… envoient des en-têtes (`X-Frame-Options`, `frame-ancestors`) qui interdisent l'incorporation. Chaque onglet web est donc une vraie WebView2 enfant de la fenêtre (API multi-webview de Tauri 2, feature `unstable`), positionnée sous la barre d'outils. Les pages web n'ont **aucun accès** aux commandes Rust : seule l'interface locale en dispose.

### Gestion de la mémoire

Chaque WebView2 coûte de la RAM. Au-delà de `max_live_tabs` (6 par défaut, réglable), les onglets les moins récemment utilisés sont **mis en veille** : leur webview est détruite, l'onglet reste dans la barre (légèrement atténué) et la page est rechargée à son URL quand on y revient. La page « Nouvel onglet » n'actualise l'horloge qu'une fois par minute.

## Limites connues du MVP

- **Verre et pages web** : le flou `backdrop-filter` agit sur le fond de l'interface, pas sur le contenu des sites (ce sont des fenêtres natives distinctes). Pour du flou *derrière* la fenêtre (Acrylic/Mica Windows 11), l'étape suivante est le crate `window-vibrancy`.
- Les boutons précédent/suivant restent actifs même sans historique (WebView2 n'expose pas `canGoBack` via cette API).
- Raccourcis clavier (Ctrl+T/W/L/R/H/B, Alt+←/→) actifs quand le focus est dans l'interface, pas quand il est dans une page web.
- Les liens `target="_blank"` s'ouvrent dans l'onglet courant (pas de nouvel onglet automatique).
- Téléchargements : gérés par WebView2 ; le bouton ouvre le dossier Téléchargements (pas de gestionnaire intégré).
- Pas de restauration de session, pas de mode privé.

## Points à vérifier au premier build

1. `WebviewBuilder::on_document_title_changed` (tabs.rs) : récent dans Tauri 2. Si absent de votre version, mettez à jour (`cargo update`) ou remplacez par un script d'initialisation.
2. Le comportement de redimensionnement des webviews enfants sous Windows (`browser::layout`).
3. Permissions : `capabilities/default.json` si une commande est refusée à l'exécution.
