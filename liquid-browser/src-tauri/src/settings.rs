use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::history::{read_json, write_json};

#[derive(Serialize, Deserialize, Clone)]
#[serde(default)]
pub struct Settings {
    pub search_engine: String, // google | duckduckgo | bing
    pub theme: String,         // dark | light
    pub max_live_tabs: u32,    // au-delà, les onglets les plus anciens sont mis en veille
}

impl Default for Settings {
    fn default() -> Self {
        Self { search_engine: "google".into(), theme: "dark".into(), max_live_tabs: 6 }
    }
}

#[tauri::command]
pub fn get_settings(app: AppHandle) -> Settings {
    read_json(&app, "settings.json")
}

#[tauri::command]
pub fn set_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    write_json(&app, "settings.json", &settings)
}
