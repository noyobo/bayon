//! Build the main window at the last saved size before first show (Electron-style).
//!
//! `tauri-plugin-window-state` still tracks moves/resizes for the next launch, but
//! must not call animated `maximize()` on cold start — that is the resize flash.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::Instant;

use serde::Deserialize;
use tauri::utils::config::Color;
use tauri::{
    App, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_window_state::DEFAULT_FILENAME;

/// Canvas hex of the theme the user last had open, so the pre-paint frame is not
/// a hardcoded dusk (or white) rectangle. Written by the frontend on theme change.
pub const CHROME_FILENAME: &str = "window-chrome.json";
/// Workspace tab paths from the last session. Tip Frame stamps the repo that
/// Rust `boot_stamp` selects from these tabs (and recents) — the frontend does
/// not re-derive the tip path.
pub const BOOT_TABS_FILENAME: &str = "boot-tabs.json";

#[derive(Debug, Deserialize)]
struct SavedWindow {
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    #[serde(default)]
    maximized: bool,
    #[serde(default)]
    fullscreen: bool,
}

#[derive(Debug, Deserialize)]
struct SavedChrome {
    background: String,
}

pub fn create_main_window(app: &mut App, launch: Instant) -> tauri::Result<()> {
    let saved = load_saved_main(app);
    let window = if let Some(existing) = app.get_webview_window("main") {
        // Platform conf merge can still auto-create; reuse and size it.
        existing
    } else {
        let config = app
            .config()
            .app
            .windows
            .first()
            .cloned()
            .expect("tauri.conf.json must define a main window");
        let mut builder = WebviewWindowBuilder::from_config(app.handle(), &config)?;
        if let Some(color) = load_saved_chrome(app) {
            builder = builder.background_color(color);
        }
        // Lynx-style initData: HEAD tip is in the page before the bundle evaluates.
        builder = builder.initialization_script(boot_script(app));
        builder.build()?
    };

    if let Some(state) = saved {
        apply_geometry(&window, &state);
    }

    // Reveal here, before the event loop starts: tao's launch activation only calls
    // `makeKeyAndOrderFront` on windows already visible at `didFinishLaunching`, so a
    // window shown after first paint opens behind whatever launched us.
    let _ = window.show();
    crate::logger::perf(
        "startup.window",
        serde_json::json!({ "shown_ms": launch.elapsed().as_millis() }),
    );

    Ok(())
}

/// `null` when there is no recent repository or it cannot be opened. `<` is escaped
/// so a path cannot close the script tag Tauri wraps this source in.
fn boot_script(app: &App) -> String {
    let tabs = load_boot_tabs(app);
    let stamp = crate::state::recent_list(app.handle())
        .ok()
        .and_then(|recents| crate::core::repo::boot_stamp(recents, tabs));
    let json = match stamp.and_then(|stamp| serde_json::to_string(&stamp).ok()) {
        Some(json) => json,
        None => "null".into(),
    };
    format!("window.__ANGKOR_BOOT__={};", json.replace('<', "\\u003c"))
}

fn load_boot_tabs(app: &App) -> Option<Vec<String>> {
    let path = app.path().app_config_dir().ok()?.join(BOOT_TABS_FILENAME);
    let raw = fs::read(path).ok()?;
    #[derive(Deserialize)]
    struct BootTabs {
        tabs: Vec<String>,
    }
    Some(serde_json::from_slice::<BootTabs>(&raw).ok()?.tabs)
}

fn load_saved_chrome(app: &App) -> Option<Color> {
    let path = app.path().app_config_dir().ok()?.join(CHROME_FILENAME);
    let raw = fs::read(path).ok()?;
    let chrome: SavedChrome = serde_json::from_slice(&raw).ok()?;
    parse_hex(&chrome.background)
}

fn parse_hex(value: &str) -> Option<Color> {
    let hex = value.strip_prefix('#').unwrap_or(value);
    if hex.len() != 6 {
        return None;
    }
    let byte = |range: std::ops::Range<usize>| u8::from_str_radix(hex.get(range)?, 16).ok();
    Some(Color(byte(0..2)?, byte(2..4)?, byte(4..6)?, 255))
}

fn load_saved_main(app: &App) -> Option<SavedWindow> {
    let path: PathBuf = app.path().app_config_dir().ok()?.join(DEFAULT_FILENAME);
    let raw = fs::read(path).ok()?;
    let map: HashMap<String, SavedWindow> = serde_json::from_slice(&raw).ok()?;
    map.into_iter()
        .find(|(label, _)| label == "main")
        .map(|(_, s)| s)
}

fn apply_geometry(window: &WebviewWindow, state: &SavedWindow) {
    if state.fullscreen {
        let _ = window.set_fullscreen(true);
        return;
    }

    if state.maximized {
        apply_maximized(window, state);
        return;
    }

    if state.width > 0 && state.height > 0 {
        let _ = window.set_size(PhysicalSize::new(state.width, state.height));
    }
    place_on_monitor(window, state);
}

fn place_on_monitor(window: &WebviewWindow, state: &SavedWindow) {
    let position = PhysicalPosition::new(state.x, state.y);
    let size = PhysicalSize::new(state.width.max(1), state.height.max(1));
    let Ok(monitors) = window.available_monitors() else {
        return;
    };
    for monitor in monitors {
        let area = monitor.position();
        let msize = monitor.size();
        let left = area.x;
        let top = area.y;
        let right = left.saturating_add(msize.width as i32);
        let bottom = top.saturating_add(msize.height as i32);
        let px = position.x;
        let py = position.y;
        let pr = px.saturating_add(size.width as i32);
        let pb = py.saturating_add(size.height as i32);
        if px < right && pr > left && py < bottom && pb > top {
            let _ = window.set_position(position);
            return;
        }
    }
}

fn fallback_work_area(window: &WebviewWindow) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    if let Some(monitor) = monitor {
        let area = monitor.work_area();
        let _ = window.set_position(PhysicalPosition::new(area.position.x, area.position.y));
        let _ = window.set_size(PhysicalSize::new(area.size.width, area.size.height));
    }
}

#[cfg(target_os = "macos")]
fn apply_maximized(window: &WebviewWindow, state: &SavedWindow) {
    // Land on the right display first, then snap to its visible frame with no animation.
    place_on_monitor(window, state);
    let Ok(ns_ptr) = window.ns_window() else {
        fallback_work_area(window);
        return;
    };
    unsafe {
        let ns_window: &objc2_app_kit::NSWindow = &*ns_ptr.cast();
        let Some(screen) = ns_window.screen() else {
            fallback_work_area(window);
            return;
        };
        let frame = screen.visibleFrame();
        ns_window.setFrame_display_animate(frame, false, false);
    }
}

#[cfg(not(target_os = "macos"))]
fn apply_maximized(window: &WebviewWindow, state: &SavedWindow) {
    place_on_monitor(window, state);
    fallback_work_area(window);
    // Windows/Linux: maximize while still hidden (no macOS zoom animation).
    let _ = window.maximize();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_theme_canvas_hex() {
        assert_eq!(parse_hex("#1e150d"), Some(Color(0x1e, 0x15, 0x0d, 255)));
        assert_eq!(parse_hex("faf7f2"), Some(Color(0xfa, 0xf7, 0xf2, 255)));
        // Garbage in the chrome file must fall back to the config color, not panic.
        assert_eq!(parse_hex("#fff"), None);
        assert_eq!(parse_hex("#gggggg"), None);
        assert_eq!(parse_hex(""), None);
    }
}
