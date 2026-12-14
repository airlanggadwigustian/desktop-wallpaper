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

/// Status baterai untuk menu bar style macOS.
#[derive(serde::Serialize)]
struct PowerStatus {
    percent: Option<u8>,
    charging: bool,
}

#[tauri::command]
fn power_status() -> PowerStatus {
    platform::power_status()
}

/// Buka aplikasi / folder / link dari Dock.
#[tauri::command]
fn launch(target: String) -> Result<(), String> {
    let target = expand_env(target.trim());
    if target.is_empty() || target.contains('"') {
        return Err("Invalid target".into());
    }
    platform::open(&target)
}

/// Ganti %NAMA% dengan isi environment variable (mis. %LOCALAPPDATA%).
fn expand_env(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) => {
                let name = &after[..end];
                match std::env::var(name) {
                    Ok(v) if !name.is_empty() => out.push_str(&v),
                    _ => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            None => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

#[cfg(windows)]
mod platform {
    use super::PowerStatus;
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    // Struktur SYSTEM_POWER_STATUS dari WinAPI (kernel32), dipanggil langsung tanpa library tambahan.
    #[repr(C)]
    #[derive(Default)]
    struct SystemPowerStatus {
        ac_line_status: u8,
        battery_flag: u8,
        battery_life_percent: u8,
        system_status_flag: u8,
        battery_life_time: u32,
        battery_full_life_time: u32,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetSystemPowerStatus(status: *mut SystemPowerStatus) -> i32;
    }

    pub fn power_status() -> PowerStatus {
        let mut s = SystemPowerStatus::default();
        let ok = unsafe { GetSystemPowerStatus(&mut s) } != 0;
        // 128 = tidak ada baterai (PC desktop), 255 = tidak diketahui
        if !ok || s.battery_flag == 128 || s.battery_life_percent > 100 {
            return PowerStatus { percent: None, charging: false };
        }
        PowerStatus {
            percent: Some(s.battery_life_percent),
            charging: s.ac_line_status == 1,
        }
    }

    pub fn open(target: &str) -> Result<(), String> {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        // "start" bisa membuka .exe, folder, link web, ms-settings:, dan shell:AppsFolder\...
        Command::new("cmd")
            .raw_arg(format!("/c start \"\" \"{target}\""))
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

#[cfg(not(windows))]
mod platform {
    use super::PowerStatus;

    pub fn power_status() -> PowerStatus {
        PowerStatus { percent: None, charging: false }
    }

    pub fn open(target: &str) -> Result<(), String> {
        let cmd = if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
        std::process::Command::new(cmd)
            .arg(target)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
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
        .invoke_handler(tauri::generate_handler![load_data, save_data, power_status, launch])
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
                .tooltip("Mac Style Wallpaper")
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
        .expect("failed to run Mac Style Wallpaper");
}
