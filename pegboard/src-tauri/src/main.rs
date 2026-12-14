// Sembunyikan jendela console di build release (Windows)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::path::PathBuf;

use tauri::menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

/// Lokasi file data: %APPDATA%\id.airlangga.desktopwallpaper\data.json
fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("data.json"))
}

/// Baca semua data (to-do, notes, foto, posisi widget).
#[tauri::command]
fn load_data(app: AppHandle) -> Result<String, String> {
    let path = data_file(&app)?;
    match fs::read_to_string(&path) {
        Ok(s) => Ok(s),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            // 1) cadangan sendiri, 2) data dari versi gabungan lama "Desktop Wallpaper"
            let legacy = path
                .parent()
                .and_then(|d| d.parent())
                .map(|root| root.join("id.airlangga.desktopwallpaper").join("data.json"));
            Ok(fs::read_to_string(path.with_file_name("data.bak.json"))
                .or_else(|e| legacy.map_or(Err(e), fs::read_to_string))
                .unwrap_or_else(|_| "{}".into()))
        }
        Err(e) => Err(e.to_string()),
    }
}

/// Simpan data secara aman: tulis ke file sementara, simpan cadangan versi lama,
/// lalu ganti file utama. Jadi data tidak rusak kalau laptop mati mendadak.
#[tauri::command]
fn save_data(app: AppHandle, data: String) -> Result<(), String> {
    let path = data_file(&app)?;
    let tmp = path.with_file_name("data.tmp.json");
    fs::write(&tmp, data.as_bytes()).map_err(|e| e.to_string())?;
    if path.exists() {
        let _ = fs::copy(&path, path.with_file_name("data.bak.json"));
    }
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.maximize();
    }
}

fn main() {
    tauri::Builder::default()
        // Kalau aplikasi dibuka lagi, cukup tampilkan jendela yang sudah ada
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main(app);
        }))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![load_data, save_data])
        .setup(|app| {
            let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);

            let show = MenuItemBuilder::with_id("show", "Show wallpaper").build(app)?;
            let hide = MenuItemBuilder::with_id("hide", "Hide").build(app)?;
            let reload = MenuItemBuilder::with_id("reload", "Reload").build(app)?;
            let auto = CheckMenuItemBuilder::with_id("autostart", "Start with Windows")
                .checked(autostart_on)
                .build(app)?;
            let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

            let menu = MenuBuilder::new(app)
                .item(&show)
                .item(&hide)
                .item(&reload)
                .separator()
                .item(&auto)
                .separator()
                .item(&quit)
                .build()?;

            let auto_item = auto.clone();
            let mut tray = TrayIconBuilder::with_id("main-tray")
                .tooltip("Pegboard Wallpaper")
                .menu(&menu)
                .on_menu_event(move |app, event| match event.id().0.as_str() {
                    "show" => show_main(app),
                    "hide" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    "reload" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.eval("location.reload()");
                        }
                    }
                    "autostart" => {
                        let launcher = app.autolaunch();
                        let on = launcher.is_enabled().unwrap_or(false);
                        let _ = if on { launcher.disable() } else { launcher.enable() };
                        let _ = auto_item.set_checked(launcher.is_enabled().unwrap_or(!on));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run Pegboard Wallpaper");
}
