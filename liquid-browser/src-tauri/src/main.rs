#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod browser;
mod history;
mod settings;
mod tabs;

use tauri::webview::WebviewBuilder;
use tauri::window::WindowBuilder;
use tauri::{LogicalPosition, LogicalSize, Manager, WebviewUrl, WindowEvent};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            // Fenêtre sans décorations natives : la barre d'onglets sert de barre de titre.
            let window = WindowBuilder::new(app, "main")
                .title("Liquid Browser")
                .inner_size(1360.0, 860.0)
                .min_inner_size(900.0, 600.0)
                .decorations(false)
                .center()
                .build()?;

            // Webview n°1 : l'interface (toolbar, onglets, pages internes).
            // Les onglets web seront ajoutés au-dessus, un par un (voir tabs.rs).
            let (w, h) = browser::window_size(&window)?;
            window.add_child(
                WebviewBuilder::new(browser::UI_LABEL, WebviewUrl::App("index.html".into())),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(w, h),
            )?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Resized(_) = event {
                browser::layout(window.app_handle());
            }
        })
        .invoke_handler(tauri::generate_handler![
            tabs::create_tab,
            tabs::switch_tab,
            tabs::close_tab,
            tabs::navigate,
            tabs::go_back,
            tabs::go_forward,
            tabs::reload,
            history::add_history,
            history::get_history,
            history::clear_history,
            history::get_bookmarks,
            history::toggle_bookmark,
            history::remove_bookmark,
            settings::get_settings,
            settings::set_settings,
            browser::open_downloads,
            browser::win_minimize,
            browser::win_toggle_maximize,
            browser::win_close,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de Liquid Browser");
}
