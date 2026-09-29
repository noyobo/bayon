//! Build the main window at the last saved size while still hidden.
//!
//! First visible frame is tip-shell (or React) via `reveal_main_window` /
//! `bring_main_to_front`. `tauri-plugin-window-state` still tracks moves/resizes
//! for the next launch, but must not call animated `maximize()` on cold start.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::Instant;

use serde::Deserialize;
use tauri::utils::config::Color;
use tauri::{
    App, AppHandle, Manager, PhysicalPosition, PhysicalSize, Theme, WebviewWindow,
    WebviewWindowBuilder,
};
use tauri_plugin_window_state::DEFAULT_FILENAME;

/// Theme canvas for the pre-paint frame. A locked theme is one `background`.
/// Follow system also stores both pair canvases; the live OS side is chosen here,
/// before `show`, so the window does not open in yesterday's appearance.
pub const CHROME_FILENAME: &str = "window-chrome.json";
/// Workspace tab paths from the last session. Tip Frame stamps the repo that
/// Rust `boot_stamp` selects from these tabs (and recents) — the frontend does
/// not re-derive the tip path.
pub const BOOT_TABS_FILENAME: &str = "boot-tabs.json";
/// Island geometry for the pre-React boot shell (toolbar + panes).
pub const LAYOUT_FILENAME: &str = "window-layout.json";

/// Design-system swatch hexes (angkor-dusk / angkor-dawn). Non-CSS defaults for
/// the native window + `__BAYON_*` when `window-chrome.json` is missing.
const DEFAULT_CANVAS_DARK: &str = "#0e0b08";
const DEFAULT_ISLAND_DARK: &str = "#1e1813";
const DEFAULT_CANVAS_LIGHT: &str = "#ede8de";
const DEFAULT_ISLAND_LIGHT: &str = "#fbfaf6";

/// Process launch Instant — first `reveal_main_window` logs `startup.window`.
static LAUNCH: OnceLock<Instant> = OnceLock::new();
static REVEALED: AtomicBool = AtomicBool::new(false);

/// Log `startup.window` on the first raise (tip shell or React fallback).
pub fn note_first_reveal() {
    if REVEALED.swap(true, Ordering::SeqCst) {
        return;
    }
    let Some(launch) = LAUNCH.get() else {
        return;
    };
    crate::logger::perf(
        "startup.window",
        serde_json::json!({ "shown_ms": launch.elapsed().as_millis() }),
    );
}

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
    island: Option<String>,
    #[serde(default)]
    follow_system: bool,
    #[serde(default)]
    light: Option<String>,
    #[serde(default)]
    dark: Option<String>,
    #[serde(default)]
    island_light: Option<String>,
    #[serde(default)]
    island_dark: Option<String>,
    #[serde(default)]
    scheme: Option<String>,
}

#[derive(Debug, Clone)]
struct LaunchColors {
    canvas: Option<String>,
    island: Option<String>,
    scheme: Option<String>,
}

pub fn create_main_window(app: &mut App, launch: Instant) -> tauri::Result<()> {
    let _ = LAUNCH.set(launch);
    let saved = load_saved_main(app);
    let chrome = load_saved_chrome(app);
    let layout = load_saved_layout(app);
    let prefers = system_prefers_dark();
    // None when follow-system is on but this platform cannot see the OS yet.
    // The page then uses matchMedia; we correct the window after it exists.
    let colors = chrome
        .as_ref()
        .map(|saved| launch_colors(saved, prefers))
        .unwrap_or_else(|| default_launch_colors(prefers));
    let colors = ensure_island_contrast(colors);
    let window = if let Some(existing) = app.get_webview_window("main") {
        // `create: false` should keep Tauri from auto-creating; reuse and size it if it did.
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
        let paint = colors
            .canvas
            .as_deref()
            .or(chrome.as_ref().map(|saved| saved.background.as_str()));
        if let Some(color) = paint.and_then(parse_hex) {
            builder = builder.background_color(color);
        }
        // Locked themes pin the webview. Follow system leaves it unset so
        // matchMedia is the OS, not yesterday's pin. Canvas hex is already set.
        if let Some(theme) = launch_theme(chrome.as_ref()) {
            builder = builder.theme(Some(theme));
        }
        // Lynx-style initData: HEAD tip is in the page before the bundle evaluates.
        builder = builder.initialization_script(boot_script(
            app,
            colors.canvas.as_deref(),
            colors.island.as_deref(),
            colors.scheme.as_deref(),
            layout.as_deref(),
        ));
        builder.build()?
    };

    // macOS already painted the live side. Other desktops learn the OS from the
    // window, still hidden, and correct before show.
    if let Some(saved) = chrome
        .as_ref()
        .filter(|_| colors.canvas.is_none())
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

    // Stay hidden until the tip shell (or React fallback) calls reveal_main_window.
    // Early show made a blank canvas wait always visible; tao's launch order-front
    // only helps windows already visible at didFinishLaunching — raise via
    // bring_main_to_front (activateIgnoringOtherApps) instead.

    // tao emits ThemeChanged only for AppleInterfaceThemeChangedNotification, and
    // drops that notification while the process is asleep. Wake and activate
    // re-read effectiveAppearance the way Chromium does.
    #[cfg(target_os = "macos")]
    system_theme_watch::install(app);

    Ok(())
}

/// `null` when there is no recent repository or it cannot be opened. `<` is escaped
/// so a path cannot close the script tag Tauri wraps this source in.
/// `canvas` is the hex Rust already painted, so the document cannot pick a different one.
fn boot_script(
    app: &App,
    canvas: Option<&str>,
    island: Option<&str>,
    scheme: Option<&str>,
    layout: Option<&str>,
) -> String {
    let tabs = load_boot_tabs(app);
    let stamp = crate::state::recent_list(app.handle())
        .ok()
        .and_then(|recents| crate::core::repo::boot_stamp(recents, tabs));
    let json = match stamp.and_then(|stamp| serde_json::to_string(&stamp).ok()) {
        Some(json) => json,
        None => "null".into(),
    };
    let canvas = serde_json::to_string(&canvas).unwrap_or_else(|_| "null".into());
    let island = serde_json::to_string(&island).unwrap_or_else(|_| "null".into());
    let scheme = serde_json::to_string(&scheme).unwrap_or_else(|_| "null".into());
    let layout = layout.unwrap_or("null");
    // Runs before HTML parse: seed globals and color-scheme as soon as <html> exists.
    format!(
        r#"window.__BAYON_BOOT__={boot};window.__BAYON_CANVAS__={canvas};window.__BAYON_ISLAND__={island};window.__BAYON_SCHEME__={scheme};window.__BAYON_LAYOUT__={layout};(function(){{try{{var r=document.documentElement;if(!r)return;var s=window.__BAYON_SCHEME__;if(!s&&window.matchMedia)s=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(s)r.style.colorScheme=s;var c=window.__BAYON_CANVAS__;if(c){{r.style.setProperty("--boot-canvas",c);r.style.background=c;}}var i=window.__BAYON_ISLAND__;if(i)r.style.setProperty("--boot-island",i);}}catch(e){{}}}})();"#,
        boot = json.replace('<', "\\u003c"),
        canvas = canvas.replace('<', "\\u003c"),
        island = island.replace('<', "\\u003c"),
        scheme = scheme.replace('<', "\\u003c"),
        layout = layout.replace('<', "\\u003c"),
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

fn load_saved_layout(app: &App) -> Option<String> {
    let path = app.path().app_config_dir().ok()?.join(LAYOUT_FILENAME);
    let raw = fs::read_to_string(path).ok()?;
    // Validate JSON so a corrupt file cannot break the init script.
    let _: serde_json::Value = serde_json::from_str(&raw).ok()?;
    Some(raw)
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

fn island_hex(chrome: &SavedChrome, prefers_dark: Option<bool>) -> &str {
    if chrome.follow_system {
        if let Some(true) = prefers_dark {
            if let Some(dark) = chrome.island_dark.as_deref() {
                return dark;
            }
        }
        if let Some(false) = prefers_dark {
            if let Some(light) = chrome.island_light.as_deref() {
                return light;
            }
        }
    }
    if let Some(island) = chrome.island.as_deref() {
        return island;
    }
    // Missing island must not fall back to canvas — plates would vanish.
    match scheme_value(chrome, prefers_dark) {
        Some("light") => DEFAULT_ISLAND_LIGHT,
        _ => DEFAULT_ISLAND_DARK,
    }
}

fn scheme_value(chrome: &SavedChrome, prefers_dark: Option<bool>) -> Option<&'static str> {
    if chrome.follow_system {
        return match prefers_dark {
            Some(true) => Some("dark"),
            Some(false) => Some("light"),
            None => None,
        };
    }
    match chrome.scheme.as_deref() {
        Some("light") => Some("light"),
        Some("dark") => Some("dark"),
        _ => Some("dark"),
    }
}

/// Window theme to pin at create. Follow system returns `None` so the webview
/// keeps reporting the OS. Pinning Light/Dark makes `matchMedia` echo that pin,
/// including yesterday's dark after an overnight shutdown. Locked chrome still
/// pins `scheme`. The OS side paints the canvas only; it must not pin.
fn launch_theme(chrome: Option<&SavedChrome>) -> Option<Theme> {
    let chrome = chrome?;
    if chrome.follow_system {
        return None;
    }
    match chrome.scheme.as_deref() {
        Some("light") => Some(Theme::Light),
        _ => Some(Theme::Dark),
    }
}

/// `None` when follow system is on but the OS side is still unknown, so the page
/// resolves it with `matchMedia` instead of a stale hex.
fn launch_canvas(chrome: &SavedChrome, prefers_dark: Option<bool>) -> Option<String> {
    if chrome.follow_system && prefers_dark.is_none() {
        return None;
    }
    Some(chrome_hex(chrome, prefers_dark).to_string())
}

fn launch_colors(chrome: &SavedChrome, prefers_dark: Option<bool>) -> LaunchColors {
    let Some(canvas) = launch_canvas(chrome, prefers_dark) else {
        return LaunchColors {
            canvas: None,
            island: None,
            scheme: None,
        };
    };
    LaunchColors {
        canvas: Some(canvas),
        island: Some(island_hex(chrome, prefers_dark).to_string()),
        scheme: scheme_value(chrome, prefers_dark).map(str::to_string),
    }
}

/// First-run / missing chrome file: dusk or dawn swatches so plates contrast.
fn default_launch_colors(prefers_dark: Option<bool>) -> LaunchColors {
    match prefers_dark {
        Some(false) => LaunchColors {
            canvas: Some(DEFAULT_CANVAS_LIGHT.into()),
            island: Some(DEFAULT_ISLAND_LIGHT.into()),
            scheme: Some("light".into()),
        },
        _ => LaunchColors {
            canvas: Some(DEFAULT_CANVAS_DARK.into()),
            island: Some(DEFAULT_ISLAND_DARK.into()),
            scheme: Some("dark".into()),
        },
    }
}

fn same_hex(a: &str, b: &str) -> bool {
    a.trim().eq_ignore_ascii_case(b.trim())
}

/// Island plates vanish when island == canvas; force a contrasting default.
fn ensure_island_contrast(mut colors: LaunchColors) -> LaunchColors {
    let Some(canvas) = colors.canvas.as_deref() else {
        return colors;
    };
    let need = match colors.island.as_deref() {
        None => true,
        Some(island) => same_hex(island, canvas),
    };
    if need {
        let light = colors.scheme.as_deref() == Some("light");
        colors.island = Some(
            if light {
                DEFAULT_ISLAND_LIGHT
            } else {
                DEFAULT_ISLAND_DARK
            }
            .into(),
        );
    }
    colors
}

/// Current OS appearance. macOS webview color is fixed at create time, so the
/// first paint has to know this before `build`. This is `NSApp.effectiveAppearance`
/// (Chromium / Electron). tao's `Window::theme()` is a cache, and `set_theme(Some)`
/// pins `NSApp.appearance` so that cache stops tracking the system.
#[cfg(target_os = "macos")]
pub(crate) fn system_prefers_dark() -> Option<bool> {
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
pub(crate) fn system_prefers_dark() -> Option<bool> {
    None
}

/// IPC runs off the main thread, where `MainThreadMarker` is `None` and the
/// read above returns `None`. Hop first. A caller that is already on the main
/// thread must read directly — queueing and then waiting would deadlock.
pub fn system_theme_for_app(app: &AppHandle) -> Option<bool> {
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        return None;
    }
    #[cfg(target_os = "macos")]
    {
        if objc2::MainThreadMarker::new().is_some() {
            return system_prefers_dark();
        }
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        if app
            .run_on_main_thread(move || {
                let _ = tx.send(system_prefers_dark());
            })
            .is_err()
        {
            return None;
        }
        rx.recv().ok().flatten()
    }
}

/// macOS posts `AppleInterfaceThemeChangedNotification` on a live toggle. It does
/// not deliver that notification for a change that happened while asleep, and
/// tao only updates its theme cache from that notification. Wake and activate
/// emit the live `system_prefers_dark` value for the page to apply.
#[cfg(target_os = "macos")]
mod system_theme_watch {
    use std::sync::OnceLock;

    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{define_class, msg_send, sel, MainThreadOnly};
    use objc2_app_kit::{
        NSApplicationDidBecomeActiveNotification, NSWorkspace, NSWorkspaceDidWakeNotification,
    };
    use objc2_foundation::{
        MainThreadMarker, NSDistributedNotificationCenter, NSNotification, NSNotificationCenter,
        NSObject, NSObjectProtocol, NSString,
    };
    use tauri::{App, AppHandle, Emitter};

    static THEME_APP: OnceLock<AppHandle> = OnceLock::new();

    fn publish() {
        let Some(app) = THEME_APP.get() else {
            return;
        };
        // This observer is main-thread only, so the read is the live OS side.
        // The page applies this bool; it must not discard it and read again.
        let _ = app.emit("system-theme", super::system_prefers_dark());
    }

    define_class!(
        #[unsafe(super = NSObject)]
        #[thread_kind = MainThreadOnly]
        struct ThemeWatcher;

        impl ThemeWatcher {
            #[unsafe(method(themeChanged:))]
            fn theme_changed(&self, _notification: &NSNotification) {
                publish();
            }
        }

        unsafe impl NSObjectProtocol for ThemeWatcher {}
    );

    impl ThemeWatcher {
        fn new(mtm: MainThreadMarker) -> Retained<Self> {
            let this = Self::alloc(mtm).set_ivars(());
            unsafe { msg_send![super(this), init] }
        }
    }

    pub fn install(app: &App) {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let _ = THEME_APP.set(app.handle().clone());
        let watcher = ThemeWatcher::new(mtm);
        let observer: &AnyObject = watcher.as_ref();
        unsafe {
            NSWorkspace::sharedWorkspace()
                .notificationCenter()
                .addObserver_selector_name_object(
                    observer,
                    sel!(themeChanged:),
                    Some(NSWorkspaceDidWakeNotification),
                    None,
                );
            NSNotificationCenter::defaultCenter().addObserver_selector_name_object(
                observer,
                sel!(themeChanged:),
                Some(NSApplicationDidBecomeActiveNotification),
                None,
            );
            let name = NSString::from_str("AppleInterfaceThemeChangedNotification");
            NSDistributedNotificationCenter::defaultCenter().addObserver_selector_name_object(
                observer,
                sel!(themeChanged:),
                Some(&name),
                None,
            );
        }
        // The center does not retain the observer. This process keeps one.
        std::mem::forget(watcher);
    }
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
            island: Some("#1a1a1a".into()),
            follow_system: follow,
            light: Some("#eeeeee".into()),
            dark: Some("#222222".into()),
            island_light: Some("#ffffff".into()),
            island_dark: Some("#333333".into()),
            scheme: Some("dark".into()),
        }
    }

    #[test]
    fn follow_system_picks_the_live_side() {
        let chrome = sample(true);
        assert_eq!(chrome_hex(&chrome, Some(false)), "#eeeeee");
        assert_eq!(chrome_hex(&chrome, Some(true)), "#222222");
        assert_eq!(island_hex(&chrome, Some(false)), "#ffffff");
        assert_eq!(island_hex(&chrome, Some(true)), "#333333");
        assert_eq!(scheme_value(&chrome, Some(true)), Some("dark"));
        assert_eq!(scheme_value(&chrome, Some(false)), Some("light"));
        assert_eq!(launch_theme(Some(&chrome)), None);
        assert_eq!(
            launch_canvas(&chrome, Some(true)).as_deref(),
            Some("#222222")
        );
        let colors = launch_colors(&chrome, Some(true));
        assert_eq!(colors.canvas.as_deref(), Some("#222222"));
        assert_eq!(colors.island.as_deref(), Some("#333333"));
        assert_eq!(colors.scheme.as_deref(), Some("dark"));
    }

    #[test]
    fn locked_theme_ignores_the_os() {
        let chrome = sample(false);
        assert_eq!(chrome_hex(&chrome, Some(true)), "#111111");
        assert_eq!(island_hex(&chrome, Some(true)), "#1a1a1a");
        assert_eq!(
            launch_canvas(&chrome, Some(true)).as_deref(),
            Some("#111111")
        );
        assert_eq!(launch_theme(Some(&chrome)), Some(Theme::Dark));
    }

    #[test]
    fn unknown_os_does_not_inject_a_stale_side() {
        let chrome = sample(true);
        assert_eq!(launch_canvas(&chrome, None), None);
        assert_eq!(chrome_hex(&chrome, None), "#111111");
        let colors = launch_colors(&chrome, None);
        assert!(colors.canvas.is_none());
        assert!(colors.island.is_none());
        assert!(colors.scheme.is_none());
        assert_eq!(launch_theme(Some(&chrome)), None);
    }

    #[test]
    fn default_launch_colors_use_swatch_contrast() {
        let dark = default_launch_colors(Some(true));
        assert_eq!(dark.canvas.as_deref(), Some(DEFAULT_CANVAS_DARK));
        assert_eq!(dark.island.as_deref(), Some(DEFAULT_ISLAND_DARK));
        assert_ne!(dark.canvas, dark.island);
        let light = default_launch_colors(Some(false));
        assert_eq!(light.canvas.as_deref(), Some(DEFAULT_CANVAS_LIGHT));
        assert_eq!(light.island.as_deref(), Some(DEFAULT_ISLAND_LIGHT));
        assert_ne!(light.canvas, light.island);
    }

    #[test]
    fn ensure_island_contrast_when_island_matches_canvas() {
        let colors = ensure_island_contrast(LaunchColors {
            canvas: Some("#111111".into()),
            island: Some("#111111".into()),
            scheme: Some("dark".into()),
        });
        assert_eq!(colors.island.as_deref(), Some(DEFAULT_ISLAND_DARK));
        let light = ensure_island_contrast(LaunchColors {
            canvas: Some("#eeeeee".into()),
            island: None,
            scheme: Some("light".into()),
        });
        assert_eq!(light.island.as_deref(), Some(DEFAULT_ISLAND_LIGHT));
    }

    #[test]
    fn missing_island_field_does_not_reuse_canvas() {
        let chrome = SavedChrome {
            background: "#111111".into(),
            island: None,
            follow_system: false,
            light: None,
            dark: None,
            island_light: None,
            island_dark: None,
            scheme: Some("dark".into()),
        };
        assert_eq!(island_hex(&chrome, Some(true)), DEFAULT_ISLAND_DARK);
        assert_ne!(
            island_hex(&chrome, Some(true)),
            chrome_hex(&chrome, Some(true))
        );
    }
}
