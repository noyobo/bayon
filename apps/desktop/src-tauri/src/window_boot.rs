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
use tauri::{App, Manager, PhysicalPosition, PhysicalSize, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_window_state::DEFAULT_FILENAME;

/// Theme canvas for the pre-paint frame. A locked theme is one `background`.
/// Follow system also stores both pair canvases; the live OS side is chosen here,
/// before `show`, so the window does not open in yesterday's appearance.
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
#[serde(rename_all = "camelCase")]
struct SavedChrome {
    background: String,
    #[serde(default)]
    follow_system: bool,
    #[serde(default)]
    light: Option<String>,
    #[serde(default)]
    dark: Option<String>,
}

pub fn create_main_window(app: &mut App, launch: Instant) -> tauri::Result<()> {
    let saved = load_saved_main(app);
    let chrome = load_saved_chrome(app);
    let prefers = system_prefers_dark();
    // None when follow-system is on but this platform cannot see the OS yet.
    // The page then uses matchMedia; we correct the window after it exists.
    let launch_canvas = chrome
        .as_ref()
        .and_then(|saved| launch_canvas(saved, prefers));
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
        let paint = launch_canvas
            .as_deref()
            .or(chrome.as_ref().map(|saved| saved.background.as_str()));
        if let Some(color) = paint.and_then(parse_hex) {
            builder = builder.background_color(color);
        }
        // Lynx-style initData: HEAD tip is in the page before the bundle evaluates.
        builder = builder.initialization_script(boot_script(app, launch_canvas.as_deref()));
        builder.build()?
    };

    // macOS already painted the live side. Other desktops learn the OS from the
    // window, still hidden, and correct before show.
    if let Some(saved) = chrome
        .as_ref()
        .filter(|_| launch_canvas.is_none())
        .filter(|saved| saved.follow_system)
    {
        let live = match window.theme() {
            Ok(tauri::Theme::Dark) => Some(true),
            Ok(tauri::Theme::Light) => Some(false),
            _ => None,
        };
        if let Some(color) = parse_hex(chrome_hex(saved, live)) {
            let _ = window.set_background_color(Some(color));
        }
    }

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
/// `canvas` is the hex Rust already painted, so the document cannot pick a different one.
fn boot_script(app: &App, canvas: Option<&str>) -> String {
    let tabs = load_boot_tabs(app);
    let stamp = crate::state::recent_list(app.handle())
        .ok()
        .and_then(|recents| crate::core::repo::boot_stamp(recents, tabs));
    let json = match stamp.and_then(|stamp| serde_json::to_string(&stamp).ok()) {
        Some(json) => json,
        None => "null".into(),
    };
    let canvas = serde_json::to_string(&canvas).unwrap_or_else(|_| "null".into());
    format!(
        "window.__ANGKOR_BOOT__={};window.__ANGKOR_CANVAS__={};",
        json.replace('<', "\\u003c"),
        canvas.replace('<', "\\u003c"),
    )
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

fn load_saved_chrome(app: &App) -> Option<SavedChrome> {
    let path = app.path().app_config_dir().ok()?.join(CHROME_FILENAME);
    let raw = fs::read(path).ok()?;
    serde_json::from_slice(&raw).ok()
}

/// Hex to paint before show. `prefers_dark` is `None` when the OS appearance is
/// not visible yet — follow system then keeps the last canvas instead of guessing.
fn chrome_hex(chrome: &SavedChrome, prefers_dark: Option<bool>) -> &str {
    if chrome.follow_system {
        if let Some(true) = prefers_dark {
            if let Some(dark) = chrome.dark.as_deref() {
                return dark;
            }
        }
        if let Some(false) = prefers_dark {
            if let Some(light) = chrome.light.as_deref() {
                return light;
            }
        }
    }
    chrome.background.as_str()
}

/// `None` when follow system is on but the OS side is still unknown, so the page
/// resolves it with `matchMedia` instead of a stale hex.
fn launch_canvas(chrome: &SavedChrome, prefers_dark: Option<bool>) -> Option<String> {
    if chrome.follow_system && prefers_dark.is_none() {
        return None;
    }
    Some(chrome_hex(chrome, prefers_dark).to_string())
}

/// Current OS appearance, before the window exists. macOS webview color is fixed
/// at create time, so this has to be known before `build`.
#[cfg(target_os = "macos")]
fn system_prefers_dark() -> Option<bool> {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSAppearanceNameAqua, NSAppearanceNameDarkAqua, NSApplication};
    use objc2_foundation::NSArray;

    let mtm = MainThreadMarker::new()?;
    let appearance = NSApplication::sharedApplication(mtm).effectiveAppearance();
    // SAFETY: AppKit documents these as process-lifetime appearance names.
    let (aqua, dark) = unsafe { (NSAppearanceNameAqua, NSAppearanceNameDarkAqua) };
    let names = NSArray::from_slice(&[aqua, dark]);
    let name = appearance.bestMatchFromAppearancesWithNames(&names)?;
    Some(name.to_string() == "NSAppearanceNameDarkAqua")
}

#[cfg(not(target_os = "macos"))]
fn system_prefers_dark() -> Option<bool> {
    None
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

    fn sample(follow: bool) -> SavedChrome {
        SavedChrome {
            background: "#111111".into(),
            follow_system: follow,
            light: Some("#eeeeee".into()),
            dark: Some("#222222".into()),
        }
    }

    #[test]
    fn follow_system_picks_the_live_side() {
        let chrome = sample(true);
        assert_eq!(chrome_hex(&chrome, Some(false)), "#eeeeee");
        assert_eq!(chrome_hex(&chrome, Some(true)), "#222222");
        assert_eq!(
            launch_canvas(&chrome, Some(true)).as_deref(),
            Some("#222222")
        );
    }

    #[test]
    fn locked_theme_ignores_the_os() {
        let chrome = sample(false);
        assert_eq!(chrome_hex(&chrome, Some(true)), "#111111");
        assert_eq!(
            launch_canvas(&chrome, Some(true)).as_deref(),
            Some("#111111")
        );
    }

    #[test]
    fn unknown_os_does_not_inject_a_stale_side() {
        let chrome = sample(true);
        assert_eq!(launch_canvas(&chrome, None), None);
        assert_eq!(chrome_hex(&chrome, None), "#111111");
    }
}
