use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

#[cfg(unix)]
use crate::ai_cli::home_dir;
use crate::error::{AppError, AppResult};

const EVENT: &str = "cli-request";
const SHIM_MARK: &str = "bayon-cli";
pub const HELP: &str = include_str!("../cli/help.txt");

static PENDING: Mutex<Option<CliRequest>> = Mutex::new(None);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CliToolStatus {
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CliRequest {
    Open {
        path: String,
    },
    Clone {
        url: String,
        into: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        branch: Option<String>,
    },
}

pub fn parse_args(args: &[String], cwd: Option<&str>) -> Option<CliRequest> {
    let rest: Vec<&str> = args.iter().skip(1).map(String::as_str).collect();
    if rest.is_empty() {
        return None;
    }
    match rest[0] {
        "-h" | "--help" | "help" => None,
        "--open" => rest.get(1).map(|path| CliRequest::Open {
            path: resolve_path(path, cwd),
        }),
        "--clone" => parse_clone_flags(&rest[1..], cwd),
        "open" => {
            if rest.get(1).is_some_and(|a| *a == "-h" || *a == "--help") {
                return None;
            }
            Some(CliRequest::Open {
                path: resolve_path(rest.get(1).copied().unwrap_or("."), cwd),
            })
        }
        "clone" => parse_clone_flags(&rest[1..], cwd),
        flag if flag.starts_with('-') => None,
        path => Some(CliRequest::Open {
            path: resolve_path(path, cwd),
        }),
    }
}

fn parse_clone_flags(args: &[&str], cwd: Option<&str>) -> Option<CliRequest> {
    let mut url = None;
    let mut branch = None;
    let mut into = None;
    let mut i = 0;
    while i < args.len() {
        match args[i] {
            "-h" | "--help" => return None,
            "-b" | "--branch" => {
                branch = args.get(i + 1).map(|s| (*s).to_string());
                i += 2;
            }
            "--into" => {
                into = args.get(i + 1).map(|s| (*s).to_string());
                i += 2;
            }
            flag if flag.starts_with('-') => i += 1,
            value => {
                url = Some((*value).to_string());
                i += 1;
            }
        }
    }
    let url = resolve_clone_url(&url?);
    let into = resolve_path(into.as_deref().unwrap_or("."), cwd);
    Some(CliRequest::Clone { url, into, branch })
}

pub fn resolve_clone_url(input: &str) -> String {
    let trimmed = input.trim();
    if trimmed.contains("://") || trimmed.starts_with("git@") {
        return trimmed.to_string();
    }
    let parts: Vec<&str> = trimmed.split('/').filter(|p| !p.is_empty()).collect();
    if parts.len() == 2 && !trimmed.starts_with('.') {
        return format!("https://github.com/{}/{}.git", parts[0], parts[1]);
    }
    trimmed.to_string()
}

pub fn resolve_path(path: &str, cwd: Option<&str>) -> String {
    if path == "." {
        return cwd
            .map(str::to_string)
            .or_else(|| {
                std::env::current_dir()
                    .ok()
                    .map(|d| d.to_string_lossy().into_owned())
            })
            .unwrap_or_else(|| path.to_string());
    }
    let p = Path::new(path);
    if p.is_absolute() {
        return path.to_string();
    }
    match cwd {
        Some(c) => Path::new(c).join(p).to_string_lossy().into_owned(),
        None => std::env::current_dir()
            .map(|d| d.join(p).to_string_lossy().into_owned())
            .unwrap_or_else(|_| path.to_string()),
    }
}

pub fn queue(request: CliRequest) {
    *PENDING.lock().expect("cli pending") = Some(request);
}

pub fn take_pending() -> Option<CliRequest> {
    PENDING.lock().expect("cli pending").take()
}

pub fn request(app: &AppHandle, request: CliRequest) {
    queue(request.clone());
    let _ = app.emit(EVENT, &request);
    focus_main(app);
}

#[cfg(target_os = "macos")]
pub fn request_open(app: &AppHandle, path: String) {
    request(app, CliRequest::Open { path });
}

pub fn focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        bring_main_to_front(&window);
    }
}

/// Unminimize, show, and raise above other apps (macOS needs app activation).
pub fn bring_main_to_front(window: &tauri::WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    // AppKit activation is main-thread only, and IPC/CLI callers are not there.
    let target = window.clone();
    let app = window.app_handle().clone();
    if app.run_on_main_thread(move || raise(&target)).is_err() {
        let _ = window.set_focus();
    }
}

fn raise(window: &tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    raise_macos(window);
    let _ = window.set_focus();
}

#[cfg(target_os = "macos")]
fn raise_macos(window: &tauri::WebviewWindow) {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSApplication;

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    // Without app activation the window opens behind the terminal that launched us.
    #[allow(deprecated)]
    NSApplication::sharedApplication(mtm).activateIgnoringOtherApps(true);
    if let Ok(ns_ptr) = window.ns_window() {
        // SAFETY: main thread, and Tauri keeps the NSWindow alive with the window.
        unsafe {
            let ns_window: &objc2_app_kit::NSWindow = &*ns_ptr.cast();
            ns_window.makeKeyAndOrderFront(None);
        }
    }
}

#[cfg(target_os = "macos")]
pub fn hide_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

pub fn status() -> Option<CliToolStatus> {
    find_shim().map(|path| status_of(&path))
}

pub fn install() -> AppResult<CliToolStatus> {
    let body = shim_body()?;
    let mut last_err = None;
    for dir in dest_dirs() {
        if let Err(error) = std::fs::create_dir_all(&dir) {
            last_err = Some(error);
            continue;
        }
        let dest = dir.join(shim_name());
        match write_shim(&dest, &body) {
            Ok(()) => return Ok(status_of(&dest)),
            Err(error) => last_err = Some(error),
        }
    }
    Err(last_err.map(AppError::from).unwrap_or_else(|| {
        AppError::other("could not find a writable directory for the command line tool")
    }))
}

pub fn uninstall() -> AppResult<()> {
    if let Some(path) = find_shim() {
        std::fs::remove_file(path)?;
    }
    Ok(())
}

pub fn on_second_instance(app: &AppHandle, argv: Vec<String>, cwd: String) {
    if let Some(request) = parse_args(&argv, Some(&cwd)) {
        self::request(app, request);
    } else {
        focus_main(app);
    }
}

// Old attach_app_menu removed - now using menu.rs module

fn write_shim(dest: &Path, body: &str) -> std::io::Result<()> {
    use std::io::Write;
    // The installer may have linked this path into the signed application.
    // Never truncate a symlink target or an unrelated command.
    if is_our_shim(dest) {
        return Ok(());
    }
    let mut file = std::fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(dest)?;
    file.write_all(body.as_bytes())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let mut perms = file.metadata()?.permissions();
        perms.set_mode(0o755);
        file.set_permissions(perms)?;
    }
    Ok(())
}

fn status_of(path: &Path) -> CliToolStatus {
    CliToolStatus {
        path: path.to_string_lossy().into_owned(),
    }
}

fn shim_name() -> &'static str {
    if cfg!(windows) {
        "bayon.cmd"
    } else {
        "bayon"
    }
}

fn dest_dirs() -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    #[cfg(unix)]
    {
        candidates.push(PathBuf::from("/usr/local/bin"));
        if let Some(home) = home_dir() {
            candidates.push(home.join(".local").join("bin"));
        }
    }
    #[cfg(windows)]
    {
        if let Some(base) = std::env::var_os("LOCALAPPDATA") {
            candidates.push(PathBuf::from(base).join("bayon").join("bin"));
        }
    }
    candidates
}

fn find_shim() -> Option<PathBuf> {
    let mut seen = std::collections::HashSet::new();
    let extra = std::env::var_os("PATH")
        .map(|path| std::env::split_paths(&path).collect::<Vec<_>>())
        .unwrap_or_default();
    for dir in dest_dirs().into_iter().chain(extra) {
        if !seen.insert(dir.clone()) {
            continue;
        }
        let dest = dir.join(shim_name());
        if is_our_shim(&dest) {
            return Some(dest);
        }
    }
    None
}

fn is_our_shim(path: &Path) -> bool {
    std::fs::read_to_string(path)
        .map(|text| text.contains(SHIM_MARK))
        .unwrap_or(false)
}

enum LaunchTarget {
    #[cfg(target_os = "macos")]
    MacApp(PathBuf),
    Binary(PathBuf),
}

fn launch_target() -> AppResult<LaunchTarget> {
    if let Ok(appimage) = std::env::var("APPIMAGE") {
        if !appimage.is_empty() {
            return Ok(LaunchTarget::Binary(PathBuf::from(appimage)));
        }
    }
    let exe = std::env::current_exe()?;
    #[cfg(target_os = "macos")]
    {
        if let Some(bundle) = exe
            .ancestors()
            .find(|p| p.extension().is_some_and(|ext| ext == "app"))
        {
            return Ok(LaunchTarget::MacApp(bundle.to_path_buf()));
        }
    }
    Ok(LaunchTarget::Binary(exe))
}

fn shim_body() -> AppResult<String> {
    let target = launch_target()?;
    Ok(match target {
        #[cfg(target_os = "macos")]
        LaunchTarget::MacApp(app) => unix_shim(&app, "app"),
        LaunchTarget::Binary(exe) => {
            if cfg!(windows) {
                windows_shim(&exe)
            } else {
                unix_shim(&exe, "exe")
            }
        }
    })
}

fn sh_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

fn unix_shim(app: &Path, kind: &str) -> String {
    include_str!("../cli/bayon.sh")
        .replace("@APP@", &sh_quote(&app.to_string_lossy()))
        .replace("@KIND@", kind)
        .replace("@HELP@", HELP.trim_end())
}

fn windows_shim(exe: &Path) -> String {
    include_str!("../cli/bayon.cmd").replace("@APP@", &exe.to_string_lossy().replace('"', ""))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(parts: &[&str]) -> Vec<String> {
        std::iter::once("bayon".to_string())
            .chain(parts.iter().map(|s| (*s).to_string()))
            .collect()
    }

    #[test]
    fn parse_open_forms() {
        assert_eq!(
            parse_args(&args(&["--open", "/tmp/repo"]), Some("/cwd")),
            Some(CliRequest::Open {
                path: "/tmp/repo".into()
            })
        );
        assert_eq!(
            parse_args(&args(&["open", "/tmp/repo"]), Some("/cwd")),
            Some(CliRequest::Open {
                path: "/tmp/repo".into()
            })
        );
        assert_eq!(
            parse_args(&args(&["/tmp/repo"]), Some("/cwd")),
            Some(CliRequest::Open {
                path: "/tmp/repo".into()
            })
        );
        assert_eq!(
            parse_args(&args(&["open"]), Some("/cwd")),
            Some(CliRequest::Open {
                path: "/cwd".into()
            })
        );
        assert_eq!(parse_args(&args(&[]), Some("/cwd")), None);
        assert_eq!(parse_args(&args(&["--help"]), None), None);
        assert_eq!(parse_args(&args(&["help"]), None), None);
    }

    #[test]
    fn parse_clone_url_slug_and_branch() {
        assert_eq!(
            parse_args(&args(&["clone", "torvalds/linux"]), Some("/src")),
            Some(CliRequest::Clone {
                url: "https://github.com/torvalds/linux.git".into(),
                into: "/src".into(),
                branch: None,
            })
        );
        assert_eq!(
            parse_args(
                &args(&["clone", "-b", "dev", "https://gitlab.com/acme/app.git"]),
                Some("/src")
            ),
            Some(CliRequest::Clone {
                url: "https://gitlab.com/acme/app.git".into(),
                into: "/src".into(),
                branch: Some("dev".into()),
            })
        );
        assert_eq!(
            parse_args(
                &args(&[
                    "--clone",
                    "git@github.com:acme/app.git",
                    "--into",
                    "/src",
                    "--branch",
                    "main"
                ]),
                Some("/cwd")
            ),
            Some(CliRequest::Clone {
                url: "git@github.com:acme/app.git".into(),
                into: "/src".into(),
                branch: Some("main".into()),
            })
        );
        assert_eq!(parse_args(&args(&["clone"]), Some("/src")), None);
    }

    #[test]
    fn resolve_keeps_absolute_and_joins_relative() {
        assert_eq!(resolve_path("/abs/repo", Some("/cwd")), "/abs/repo");
        assert_eq!(
            resolve_path("repo", Some("/cwd")),
            Path::new("/cwd").join("repo").to_string_lossy()
        );
    }

    #[test]
    fn pending_is_taken_once() {
        queue(CliRequest::Open {
            path: "/once".into(),
        });
        assert_eq!(
            take_pending(),
            Some(CliRequest::Open {
                path: "/once".into()
            })
        );
        assert_eq!(take_pending(), None);
    }

    #[cfg(unix)]
    #[test]
    fn installer_link_and_unrelated_commands_are_preserved() {
        let temp = tempfile::tempdir().unwrap();
        let command = temp.path().join("bayon");
        let bundled = temp.path().join("bayon-cli");
        std::fs::write(&bundled, "# bayon-cli").unwrap();
        std::os::unix::fs::symlink(&bundled, &command).unwrap();
        write_shim(&command, "replacement").unwrap();
        assert_eq!(std::fs::read_to_string(&bundled).unwrap(), "# bayon-cli");
        std::fs::write(&bundled, "unrelated").unwrap();
        assert!(write_shim(&command, "replacement").is_err());
        assert_eq!(std::fs::read_to_string(&bundled).unwrap(), "unrelated");
    }

    #[test]
    fn unix_shim_lists_the_github_desktop_commands() {
        let body = unix_shim(Path::new("/Applications/Bayon.app"), "app");
        assert!(body.contains(SHIM_MARK));
        assert!(body.contains("APP='/Applications/Bayon.app'"));
        assert!(body.contains("open -a \"$APP\""));
        assert!(body.contains("bayon open [path]"));
        assert!(body.contains("bayon clone [-b branch] <url>"));
        assert!(body.contains("torvalds/linux"));
        assert!(body.contains("abs=$(resolve \"$2\") || exit 1"));
        assert!(!body.contains("launch_open \"$(resolve"));
        assert_eq!(HELP.lines().next(), Some("Usage:"));
    }

    #[cfg(unix)]
    #[test]
    fn dest_dirs_are_usr_local_then_home_local() {
        let dirs = dest_dirs();
        assert_eq!(dirs.first(), Some(&PathBuf::from("/usr/local/bin")));
        assert!(!dirs.iter().any(|dir| dir == Path::new("/opt/homebrew/bin")));
    }
}
