# Desktop Wallpaper

Interactive desktop wallpapers for Windows, built with **Tauri 2 + Rust** and plain HTML/CSS/JS.

The app runs as a borderless, full-screen window that stays behind all other windows, so your wallpaper turns into a small personal dashboard: clock, calendar, to-do list, sticky notes, and photo frames.

There are two separate apps in this repo. Pick the style you like:

| Folder | App | Look |
|---|---|---|
| `pegboard/` | **Pegboard Wallpaper** | Yellow pegboard, paper widgets, stickers |
| `macos/` | **Mac Style Wallpaper** | Menu bar, dock, glass widgets, analog clock, battery |

---

## Features

- Clock and calendar
- To-do list per date
- Sticky notes
- 3 photo frames
- Data is saved locally on your PC (nothing is sent anywhere)
- System tray menu: show, hide, reload, **Start with Windows**, quit
- Single instance: running one wallpaper closes the other, so they never overlap
- Small, size-optimized release build

---

## Requirements

| | |
|---|---|
| OS | Windows 10 or Windows 11 (64-bit) |
| Disk space | About 6–8 GB free for the first build (mostly Visual Studio C++ Build Tools) |
| Internet | Needed for the first setup (downloads Build Tools, Rust, and Tauri CLI) |
| winget | Comes with "App Installer" from the Microsoft Store (already on most Windows 10/11 PCs) |

You do **not** need to install Rust, Build Tools, or WebView2 yourself. The setup script checks and installs them for you.

---

## Installation (step by step)

### 1. Download the code

**Option A – with Git**

```bash
git clone https://github.com/airlanggadwigustian/desktop-wallpaper.git
cd desktop-wallpaper
```

**Option B – without Git**

1. On the GitHub page, click the green **Code** button → **Download ZIP**.
2. Extract the ZIP to a folder, for example `C:\Apps\desktop-wallpaper`.

> Tip: avoid folders synced by OneDrive or folders with very long paths. A short path like `C:\Apps\desktop-wallpaper` works best.

### 2. Turn off Smart App Control (only if it is on)

Windows 11 Smart App Control can block the build tools.

1. Open **Windows Security** → **App & browser control** → **Smart App Control settings**.
2. If it says **On** or **Evaluation**, set it to **Off** while building.

### 3. Run the setup

1. Open the project folder.
2. Double-click **`jalankan-setup.bat`**.
3. When asked, type **`1`** for Pegboard Wallpaper or **`2`** for Mac Style Wallpaper.

You can also go straight into `pegboard\` or `macos\` and double-click the `jalankan-setup.bat` inside that folder.

The script then runs these steps automatically (messages are in Indonesian):

| Step | What happens | First-time duration |
|---|---|---|
| 0/5 | Checks Windows, PowerShell, winget, Rust | a few seconds |
| 1/5 | Installs Visual Studio 2022 C++ Build Tools (if missing) | 10–30 minutes |
| 2/5 | Installs Microsoft WebView2 Runtime (if missing) | 1–2 minutes |
| 3/5 | Installs Rust (rustup, `stable-msvc` toolchain) | 2–5 minutes |
| 4/5 | Installs Tauri CLI (`cargo install tauri-cli`) | 3–8 minutes |
| 5/5 | Builds the app, installs it, and starts it | 4–8 minutes |

If a **User Account Control (UAC)** window pops up during step 1, click **Yes**.

When you see **"Selesai!"** in green, the wallpaper is running.

The next time you run the setup, steps 1–4 are skipped, so it only takes a few minutes.

### 4. Make it start with Windows

1. Find the app icon in the **system tray** (bottom-right corner, click `^` if hidden).
2. Right-click it → check **Start with Windows**.

---

## Using the app

Right-click the tray icon to open the menu:

| Menu | Action |
|---|---|
| Show wallpaper | Bring the wallpaper back if it was hidden |
| Hide | Hide the wallpaper temporarily |
| Reload | Reload the UI |
| Start with Windows | Turn autostart on/off |
| Quit | Close the app |

To switch style, just run the setup again and pick the other app. The running wallpaper will be closed automatically.

### Where is my data?

Each app keeps its own data (to-dos, notes, photos) in a JSON file:

- Pegboard: `%APPDATA%\id.airlangga.pegboardwallpaper\data.json`
- Mac Style: `%APPDATA%\id.airlangga.macstylewallpaper\data.json`

Paste the path into File Explorer's address bar to open it. Copy this file if you want a backup.

---

## Uninstall

1. Right-click the tray icon → **Quit**.
2. Open **Settings** → **Apps** → **Installed apps**.
3. Find **Pegboard Wallpaper** or **Mac Style Wallpaper** → **Uninstall**.
4. (Optional) Delete the data folder listed above.

---

## Troubleshooting

| Problem | Solution |
|---|---|
| `winget tidak ditemukan` (winget not found) | Install **App Installer** from the Microsoft Store, then run the setup again. |
| Build fails right after installing Build Tools | Restart your PC, then run the setup again. |
| Build is blocked or the `.exe` gets deleted | Turn off Smart App Control (step 2) and check your antivirus. |
| Wallpaper does not appear | Right-click the tray icon → **Show wallpaper**, or **Reload**. |
| Something else went wrong | Open `setup-log-pegboard.txt` or `setup-log-macos.txt` in the project folder and read the last lines. |

---

## Development

Run the app in dev mode:

```bash
cd pegboard/src-tauri   # or macos/src-tauri
cargo tauri dev
```

Build a release installer manually:

```bash
cd pegboard/src-tauri   # or macos/src-tauri
cargo tauri build
# installer: target/release/bundle/nsis/*-setup.exe
```

You can also open `pegboard/src/index.html` or `macos/src/index.html` directly in a browser to work on the UI (saving data only works inside the app).

### Project structure

```
desktop-wallpaper/
├── jalankan-setup.bat      # launcher: pick an app, then runs setup.ps1
├── setup.ps1               # installs prerequisites, builds, installs, and starts the app
├── pegboard/
│   ├── jalankan-setup.bat
│   ├── src/                # UI: index.html, style.css, main.js
│   └── src-tauri/          # Rust: src/main.rs, tauri.conf.json, icons
└── macos/
    ├── jalankan-setup.bat
    ├── src/                # UI: index.html, style.css, macos.css, main.js, fonts/
    └── src-tauri/
```

### Tech stack

- [Tauri 2](https://tauri.app/) (Rust) with `tray-icon`, `tauri-plugin-autostart`, `tauri-plugin-single-instance`
- Vanilla HTML, CSS, and JavaScript (no framework, no bundler)
- NSIS installer

---

## Contributing

Issues and pull requests are welcome. For bigger changes, please open an issue first to discuss what you would like to change.

## License

[MIT](LICENSE) © 2026 Airlangga Dwi Gustian

The Mac Style app bundles the [Inter](https://rsms.me/inter/) font, licensed under the SIL Open Font License 1.1 (see `macos/src/fonts/LICENSE-Inter.txt`).
