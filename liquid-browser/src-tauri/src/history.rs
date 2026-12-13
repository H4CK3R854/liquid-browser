//! Persistance locale (JSON dans le dossier de données de l'application) : historique + favoris.

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::{fs, sync::Mutex};
use tauri::{AppHandle, Manager};

const MAX_HISTORY: usize = 2000;
static IO: Mutex<()> = Mutex::new(()); // sérialise les accès disque

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Entry {
    pub url: String,
    pub title: String,
    pub ts: u64,
}

pub fn read_json<T: DeserializeOwned + Default>(app: &AppHandle, name: &str) -> T {
    let Ok(dir) = app.path().app_data_dir() else { return T::default() };
    fs::read_to_string(dir.join(name))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

/// Écriture atomique (fichier temporaire + renommage) : pas de JSON tronqué si l'app est tuée.
pub fn write_json<T: Serialize>(app: &AppHandle, name: &str, value: &T) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let tmp = dir.join(format!("{name}.tmp"));
    let data = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    fs::write(&tmp, data).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(name)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_history(app: AppHandle, url: String, title: String, ts: u64) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Ok(());
    }
    let _g = IO.lock().map_err(|e| e.to_string())?;
    let mut list: Vec<Entry> = read_json(&app, "history.json");
    match list.last_mut() {
        Some(last) if last.url == url => {
            if !title.is_empty() {
                last.title = title;
            }
            last.ts = ts;
        }
        _ => list.push(Entry { url, title, ts }),
    }
    if list.len() > MAX_HISTORY {
        let excess = list.len() - MAX_HISTORY;
        list.drain(0..excess);
    }
    write_json(&app, "history.json", &list)
}

#[tauri::command]
pub fn get_history(app: AppHandle) -> Vec<Entry> {
    let _g = IO.lock();
    let mut list: Vec<Entry> = read_json(&app, "history.json");
    list.reverse(); // plus récent d'abord
    list
}

#[tauri::command]
pub fn clear_history(app: AppHandle) -> Result<(), String> {
    let _g = IO.lock().map_err(|e| e.to_string())?;
    write_json(&app, "history.json", &Vec::<Entry>::new())
}

#[tauri::command]
pub fn get_bookmarks(app: AppHandle) -> Vec<Entry> {
    let _g = IO.lock();
    read_json(&app, "bookmarks.json")
}

/// Renvoie `true` si le favori vient d'être ajouté, `false` s'il vient d'être retiré.
#[tauri::command]
pub fn toggle_bookmark(app: AppHandle, url: String, title: String) -> Result<bool, String> {
    let _g = IO.lock().map_err(|e| e.to_string())?;
    let mut list: Vec<Entry> = read_json(&app, "bookmarks.json");
    let added = if let Some(pos) = list.iter().position(|b| b.url == url) {
        list.remove(pos);
        false
    } else {
        list.push(Entry { url, title, ts: 0 });
        true
    };
    write_json(&app, "bookmarks.json", &list)?;
    Ok(added)
}

#[tauri::command]
pub fn remove_bookmark(app: AppHandle, url: String) -> Result<(), String> {
    let _g = IO.lock().map_err(|e| e.to_string())?;
    let mut list: Vec<Entry> = read_json(&app, "bookmarks.json");
    list.retain(|b| b.url != url);
    write_json(&app, "bookmarks.json", &list)
}
