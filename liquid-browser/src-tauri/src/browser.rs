//! Helpers de géométrie et commandes liées à la fenêtre.

use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Window};
use url::Url;

/// Hauteur (px logiques) de la zone d'interface : barre d'onglets + barre d'outils.
/// DOIT rester synchronisée avec `--chrome-h` dans src/styles/global.css.
pub const CHROME_HEIGHT: f64 = 96.0;
pub const UI_LABEL: &str = "ui";
pub const TAB_PREFIX: &str = "tab-";

pub fn tab_label(id: &str) -> String {
    format!("{TAB_PREFIX}{id}")
}

/// N'accepte que http(s) : une page web ne doit jamais pouvoir nous faire ouvrir file://, etc.
pub fn parse_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|e| format!("URL invalide : {e}"))?;
    match url.scheme() {
        "http" | "https" => Ok(url),
        other => Err(format!("Schéma non autorisé : {other}")),
    }
}

pub fn window_size(window: &Window) -> Result<(f64, f64), String> {
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let size = window
        .inner_size()
        .map_err(|e| e.to_string())?
        .to_logical::<f64>(scale);
    Ok((size.width, size.height))
}

pub fn content_size(window: &Window) -> Result<(f64, f64), String> {
    let (w, h) = window_size(window)?;
    Ok((w, (h - CHROME_HEIGHT).max(1.0)))
}

/// Replace toutes les webviews : l'UI occupe la fenêtre entière, chaque onglet la zone sous la barre.
pub fn layout(app: &AppHandle) {
    let Some(window) = app.get_window("main") else { return };
    let Ok((w, h)) = window_size(&window) else { return };
    if w < 1.0 || h < 1.0 {
        return; // fenêtre minimisée
    }
    for (label, webview) in app.webviews() {
        if label == UI_LABEL {
            let _ = webview.set_position(LogicalPosition::new(0.0, 0.0));
            let _ = webview.set_size(LogicalSize::new(w, h));
        } else if label.starts_with(TAB_PREFIX) {
            let _ = webview.set_position(LogicalPosition::new(0.0, CHROME_HEIGHT));
            let _ = webview.set_size(LogicalSize::new(w, (h - CHROME_HEIGHT).max(1.0)));
        }
    }
}

#[tauri::command]
pub fn open_downloads(app: AppHandle) -> Result<(), String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    #[cfg(windows)]
    std::process::Command::new("explorer")
        .arg(dir)
        .spawn()
        .map_err(|e| e.to_string())?;
    #[cfg(not(windows))]
    let _ = dir;
    Ok(())
}

#[tauri::command]
pub fn win_minimize(app: AppHandle) {
    if let Some(w) = app.get_window("main") {
        let _ = w.minimize();
    }
}

#[tauri::command]
pub fn win_toggle_maximize(app: AppHandle) {
    if let Some(w) = app.get_window("main") {
        if w.is_maximized().unwrap_or(false) {
            let _ = w.unmaximize();
        } else {
            let _ = w.maximize();
        }
    }
}

#[tauri::command]
pub fn win_close(app: AppHandle) {
    if let Some(w) = app.get_window("main") {
        let _ = w.close();
    }
}
