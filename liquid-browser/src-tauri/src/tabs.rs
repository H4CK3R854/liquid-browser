//! Un onglet web = une WebView2 native enfant de la fenêtre principale.
//! Pourquoi pas des <iframe> ? Google, YouTube, GitHub… envoient X-Frame-Options / CSP
//! frame-ancestors et refusent d'être incorporés. Une vraie WebView n'a pas cette limite.

use serde::Serialize;
use tauri::webview::{PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl};

use crate::browser::{self, CHROME_HEIGHT, TAB_PREFIX};

#[derive(Clone, Serialize)]
struct NavPayload {
    id: String,
    url: String,
}
#[derive(Clone, Serialize)]
struct TitlePayload {
    id: String,
    title: String,
}
#[derive(Clone, Serialize)]
struct LoadPayload {
    id: String,
    loading: bool,
    url: String,
}

/// Les liens target="_blank" et window.open() ouvriraient une fenêtre non gérée :
/// on les redirige dans l'onglet courant.
const INIT_SCRIPT: &str = r#"
(function () {
  if (window.top !== window) return;
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[target]') : null;
    if (a && a.target && a.target !== '_self') a.target = '_self';
  }, true);
  window.open = function (u) { if (u) { window.location.href = u; } return null; };
})();
"#;

// async : sous Windows, créer une webview depuis une commande synchrone peut provoquer un blocage.
#[tauri::command]
pub async fn create_tab(app: AppHandle, id: String, url: String) -> Result<(), String> {
    let window = app.get_window("main").ok_or("fenêtre principale introuvable")?;
    let parsed = browser::parse_url(&url)?;
    let (w, h) = browser::content_size(&window)?;

    let (a_nav, id_nav) = (app.clone(), id.clone());
    let (a_load, id_load) = (app.clone(), id.clone());
    let (a_title, id_title) = (app.clone(), id.clone());

    let builder = WebviewBuilder::new(browser::tab_label(&id), WebviewUrl::External(parsed))
        .initialization_script(INIT_SCRIPT)
        .on_navigation(move |u| {
            let _ = a_nav.emit(
                "tab-navigated",
                NavPayload { id: id_nav.clone(), url: u.to_string() },
            );
            matches!(u.scheme(), "http" | "https" | "about" | "blob" | "data")
        })
        .on_page_load(move |_wv, payload| {
            let loading = matches!(payload.event(), PageLoadEvent::Started);
            let _ = a_load.emit(
                "tab-loading",
                LoadPayload { id: id_load.clone(), loading, url: payload.url().to_string() },
            );
        })
        .on_document_title_changed(move |_wv, title| {
            let _ = a_title.emit("tab-title", TitlePayload { id: id_title.clone(), title });
        });

    window
        .add_child(builder, LogicalPosition::new(0.0, CHROME_HEIGHT), LogicalSize::new(w, h))
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Affiche l'onglet `id` et masque tous les autres. `None` = aucune page web (page interne).
#[tauri::command]
pub async fn switch_tab(app: AppHandle, id: Option<String>) -> Result<(), String> {
    let active = id.map(|i| browser::tab_label(&i));
    for (label, webview) in app.webviews() {
        if !label.starts_with(TAB_PREFIX) {
            continue;
        }
        if Some(&label) == active.as_ref() {
            let _ = webview.show();
        } else {
            let _ = webview.hide();
        }
    }
    browser::layout(&app);
    if let Some(label) = active {
        if let Some(webview) = app.get_webview(&label) {
            let _ = webview.set_focus();
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn close_tab(app: AppHandle, id: String) -> Result<(), String> {
    if let Some(webview) = app.get_webview(&browser::tab_label(&id)) {
        webview.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn tab(app: &AppHandle, id: &str) -> Result<tauri::Webview, String> {
    app.get_webview(&browser::tab_label(id)).ok_or_else(|| "onglet introuvable".to_string())
}

#[tauri::command]
pub async fn navigate(app: AppHandle, id: String, url: String) -> Result<(), String> {
    let parsed = browser::parse_url(&url)?;
    tab(&app, &id)?.navigate(parsed).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn go_back(app: AppHandle, id: String) -> Result<(), String> {
    tab(&app, &id)?.eval("history.back()").map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn go_forward(app: AppHandle, id: String) -> Result<(), String> {
    tab(&app, &id)?.eval("history.forward()").map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn reload(app: AppHandle, id: String) -> Result<(), String> {
    tab(&app, &id)?.eval("location.reload()").map_err(|e| e.to_string())
}
