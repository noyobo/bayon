use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::Serialize;

use crate::ai_cli::search_path;
use crate::error::{AppError, AppResult};

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TerminalInfo {
    pub id: String,
    pub label: String,
    pub path: String,
    pub launch: String,
}

struct TerminalSpec {
    id: &'static str,
    label: &'static str,
    bins: &'static [&'static str],
    app: Option<&'static str>,
    flatpak: Option<&'static str>,
    cwd: Cwd,
}

enum Cwd {
    /// Directory is the last argument (`open -a App DIR` / `warp DIR`).
    Trailing,
    /// Extra args, then the directory (`wt -d DIR`).
    Prefix(&'static [&'static str]),
    /// Flag concatenated with the directory (`--working-directory=DIR`).
    Equals(&'static str),
    /// `cmd /C start cmd.exe /K cd /d DIR`
    WinCmd,
    /// `powershell -NoExit -Command Set-Location -LiteralPath 'DIR'`
    WinPowerShell,
}

const TERMINALS: &[TerminalSpec] = &[
    TerminalSpec {
        id: "terminal",
        label: "Terminal",
        bins: &[],
        app: Some("Utilities/Terminal"),
        flatpak: None,
        cwd: Cwd::Trailing,
    },
    TerminalSpec {
        id: "iterm2",
        label: "iTerm2",
        bins: &[],
        app: Some("iTerm"),
        flatpak: None,
        cwd: Cwd::Trailing,
    },
    TerminalSpec {
        id: "warp",
        label: "Warp",
        bins: &["warp"],
        app: Some("Warp"),
        flatpak: None,
        cwd: Cwd::Trailing,
    },
    TerminalSpec {
        id: "ghostty",
        label: "Ghostty",
        bins: &["ghostty"],
        app: Some("Ghostty"),
        flatpak: Some("com.mitchellh.ghostty"),
        cwd: Cwd::Equals("--working-directory="),
    },
    TerminalSpec {
        id: "alacritty",
        label: "Alacritty",
        bins: &["alacritty"],
        app: Some("Alacritty"),
        flatpak: Some("io.alacritty.Alacritty"),
        cwd: Cwd::Prefix(&["--working-directory"]),
    },
    TerminalSpec {
        id: "kitty",
        label: "Kitty",
        bins: &["kitty"],
        app: Some("kitty"),
        flatpak: None,
        cwd: Cwd::Prefix(&["--directory"]),
    },
    TerminalSpec {
        id: "wezterm",
        label: "WezTerm",
        bins: &["wezterm"],
        app: Some("WezTerm"),
        flatpak: Some("org.wezfurlong.wezterm"),
        cwd: Cwd::Prefix(&["start", "--cwd"]),
    },
    TerminalSpec {
        id: "windows-terminal",
        label: "Windows Terminal",
        bins: &["wt"],
        app: None,
        flatpak: None,
        cwd: Cwd::Prefix(&["-d"]),
    },
    TerminalSpec {
        id: "powershell",
        label: "PowerShell",
        bins: &["powershell"],
        app: None,
        flatpak: None,
        cwd: Cwd::WinPowerShell,
    },
    TerminalSpec {
        id: "cmd",
        label: "Command Prompt",
        bins: &["cmd"],
        app: None,
        flatpak: None,
        cwd: Cwd::WinCmd,
    },
    TerminalSpec {
        id: "git-bash",
        label: "Git Bash",
        bins: &["git-bash"],
        app: None,
        flatpak: None,
        cwd: Cwd::Equals("--cd="),
    },
    TerminalSpec {
        id: "gnome-terminal",
        label: "GNOME Terminal",
        bins: &["gnome-terminal"],
        app: None,
        flatpak: Some("org.gnome.Terminal"),
        cwd: Cwd::Equals("--working-directory="),
    },
    TerminalSpec {
        id: "konsole",
        label: "Konsole",
        bins: &["konsole"],
        app: None,
        flatpak: Some("org.kde.konsole"),
        cwd: Cwd::Prefix(&["--workdir"]),
    },
    TerminalSpec {
        id: "xfce4-terminal",
        label: "Xfce Terminal",
        bins: &["xfce4-terminal"],
        app: None,
        flatpak: None,
        cwd: Cwd::Equals("--working-directory="),
    },
];

const LAUNCH_BINARY: &str = "binary";
const LAUNCH_APP: &str = "app";

pub fn detect() -> Vec<TerminalInfo> {
    let path_env = search_path(None);
    let cwd = std::env::current_dir().unwrap_or_else(|_| std::env::temp_dir());
    TERMINALS
        .iter()
        .filter_map(|spec| locate(spec, &path_env, &cwd))
        .collect()
}

fn locate(spec: &TerminalSpec, path_env: &std::ffi::OsStr, cwd: &Path) -> Option<TerminalInfo> {
    for bin in spec.bins {
        if let Ok(path) = which::which_in(bin, Some(path_env), cwd) {
            return Some(info(spec, &path, LAUNCH_BINARY));
        }
    }
    #[cfg(windows)]
    if let Some(path) = extra_windows_path(spec.id) {
        return Some(info(spec, &path, LAUNCH_BINARY));
    }
    #[cfg(target_os = "macos")]
    if let Some(app) = spec.app {
        for root in app_roots() {
            let bundle = root.join(format!("{app}.app"));
            if bundle.is_dir() {
                return Some(info(spec, &bundle, LAUNCH_APP));
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = spec.app;
    #[cfg(target_os = "linux")]
    if let Some(app_id) = spec.flatpak {
        for root in flatpak_export_roots() {
            let wrapper = root.join(app_id);
            if wrapper.is_file() {
                return Some(info(spec, &wrapper, LAUNCH_BINARY));
            }
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = spec.flatpak;
    None
}

#[cfg(windows)]
fn extra_windows_path(id: &str) -> Option<PathBuf> {
    let mut candidates = Vec::new();
    match id {
        "git-bash" => {
            if let Some(pf) = std::env::var_os("ProgramFiles") {
                candidates.push(PathBuf::from(pf).join(r"Git\git-bash.exe"));
            }
            if let Some(pf) = std::env::var_os("ProgramFiles(x86)") {
                candidates.push(PathBuf::from(pf).join(r"Git\git-bash.exe"));
            }
        }
        "windows-terminal" => {
            if let Some(local) = std::env::var_os("LOCALAPPDATA") {
                candidates.push(PathBuf::from(local).join(r"Microsoft\WindowsApps\wt.exe"));
            }
        }
        _ => {}
    }
    candidates.into_iter().find(|path| path.is_file())
}

#[cfg(target_os = "linux")]
fn flatpak_export_roots() -> Vec<PathBuf> {
    let mut roots = vec![PathBuf::from("/var/lib/flatpak/exports/bin")];
    if let Some(home) = crate::ai_cli::home_dir() {
        roots.push(home.join(".local/share/flatpak/exports/bin"));
    }
    roots
}

fn info(spec: &TerminalSpec, path: &Path, launch: &str) -> TerminalInfo {
    TerminalInfo {
        id: spec.id.to_string(),
        label: spec.label.to_string(),
        path: path.to_string_lossy().into_owned(),
        launch: launch.to_string(),
    }
}

#[cfg(target_os = "macos")]
fn app_roots() -> Vec<PathBuf> {
    let mut roots = vec![PathBuf::from("/Applications")];
    if let Some(home) = crate::ai_cli::home_dir() {
        roots.push(home.join("Applications"));
    }
    roots
}

pub fn open(terminal_id: &str, target: &str) -> AppResult<TerminalInfo> {
    let terminal = detect()
        .into_iter()
        .find(|terminal| terminal.id == terminal_id)
        .ok_or_else(|| {
            AppError::other(format!(
                "{terminal_id} is not installed on this machine any more — pick another terminal in Settings → Integrations"
            ))
        })?;
    launch(&terminal, Path::new(target))?;
    Ok(terminal)
}

fn spec_for(id: &str) -> Option<&'static TerminalSpec> {
    TERMINALS.iter().find(|spec| spec.id == id)
}

fn win_quoted(path: &str) -> String {
    if path.bytes().any(|b| b == b' ' || b == b'"') {
        format!("\"{}\"", path.replace('"', "\"\""))
    } else {
        path.to_string()
    }
}

fn command_for(terminal: &TerminalInfo, target: &Path) -> Command {
    let spec = spec_for(&terminal.id).unwrap_or(&TERMINALS[0]);
    let dir = target.to_string_lossy();
    match spec.cwd {
        Cwd::WinCmd => {
            let mut command = Command::new("cmd");
            command.args([
                "/C",
                "start",
                "",
                "cmd.exe",
                "/K",
                &format!("cd /d {}", win_quoted(&dir)),
            ]);
            command
        }
        Cwd::WinPowerShell => {
            let escaped = dir.replace('\'', "''");
            let mut command = Command::new(&terminal.path);
            command.args([
                "-NoExit",
                "-Command",
                &format!("Set-Location -LiteralPath '{escaped}'"),
            ]);
            command
        }
        Cwd::Trailing | Cwd::Prefix(_) | Cwd::Equals(_) if terminal.launch == LAUNCH_APP => {
            mac_app_command(terminal, spec, &dir)
        }
        Cwd::Trailing | Cwd::Prefix(_) | Cwd::Equals(_) => binary_command(terminal, spec, &dir),
    }
}

fn mac_app_command(terminal: &TerminalInfo, spec: &TerminalSpec, dir: &str) -> Command {
    let mut command = Command::new("open");
    match spec.cwd {
        Cwd::Trailing => {
            command.arg("-a").arg(&terminal.path).arg(dir);
        }
        Cwd::Prefix(args) => {
            command.args(["-n", "-a"]).arg(&terminal.path).arg("--args");
            command.args(args.iter().copied());
            command.arg(dir);
        }
        Cwd::Equals(flag) => {
            command.args(["-n", "-a"]).arg(&terminal.path).arg("--args");
            command.arg(format!("{flag}{dir}"));
        }
        Cwd::WinCmd | Cwd::WinPowerShell => unreachable!("Windows cwd styles are not macOS apps"),
    }
    command
}

fn binary_command(terminal: &TerminalInfo, spec: &TerminalSpec, dir: &str) -> Command {
    let mut command = Command::new(&terminal.path);
    match spec.cwd {
        Cwd::Trailing => {
            command.arg(dir);
        }
        Cwd::Prefix(args) => {
            command.args(args.iter().copied());
            command.arg(dir);
        }
        Cwd::Equals(flag) => {
            command.arg(format!("{flag}{dir}"));
        }
        Cwd::WinCmd | Cwd::WinPowerShell => unreachable!("Windows cwd styles use command_for"),
    }
    command
}

fn launch(terminal: &TerminalInfo, target: &Path) -> AppResult<()> {
    let mut command = command_for(terminal, target);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    command.spawn()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn terminal(id: &str, path: &str, launch: &str) -> TerminalInfo {
        TerminalInfo {
            id: id.into(),
            label: id.into(),
            path: path.into(),
            launch: launch.into(),
        }
    }

    fn args_of(command: &Command) -> Vec<String> {
        command
            .get_args()
            .map(|arg| arg.to_string_lossy().into_owned())
            .collect()
    }

    #[test]
    fn terminal_ids_are_unique() {
        let mut ids: Vec<&str> = TERMINALS.iter().map(|spec| spec.id).collect();
        let all_bins: Vec<&str> = TERMINALS
            .iter()
            .flat_map(|spec| spec.bins.iter().copied())
            .collect();
        let mut bins = all_bins.clone();
        ids.sort();
        bins.sort();
        ids.dedup();
        bins.dedup();
        assert_eq!(ids.len(), TERMINALS.len());
        assert_eq!(bins.len(), all_bins.len());
    }

    #[test]
    fn iterm_passes_the_directory_to_open() {
        let command = command_for(
            &terminal("iterm2", "/Applications/iTerm.app", LAUNCH_APP),
            Path::new("/repo"),
        );
        assert_eq!(command.get_program(), "open");
        assert_eq!(
            args_of(&command),
            ["-a", "/Applications/iTerm.app", "/repo"]
        );
    }

    #[test]
    fn alacritty_app_uses_working_directory_args() {
        let command = command_for(
            &terminal("alacritty", "/Applications/Alacritty.app", LAUNCH_APP),
            Path::new("/repo"),
        );
        assert_eq!(
            args_of(&command),
            [
                "-n",
                "-a",
                "/Applications/Alacritty.app",
                "--args",
                "--working-directory",
                "/repo"
            ]
        );
    }

    #[test]
    fn ghostty_app_glues_the_working_directory_flag() {
        let command = command_for(
            &terminal("ghostty", "/Applications/Ghostty.app", LAUNCH_APP),
            Path::new("/repo"),
        );
        assert_eq!(
            args_of(&command),
            [
                "-n",
                "-a",
                "/Applications/Ghostty.app",
                "--args",
                "--working-directory=/repo"
            ]
        );
    }

    #[test]
    fn wezterm_app_starts_with_cwd() {
        let command = command_for(
            &terminal("wezterm", "/Applications/WezTerm.app", LAUNCH_APP),
            Path::new("/repo"),
        );
        assert_eq!(
            args_of(&command),
            [
                "-n",
                "-a",
                "/Applications/WezTerm.app",
                "--args",
                "start",
                "--cwd",
                "/repo"
            ]
        );
    }

    #[test]
    fn kitty_binary_uses_directory_flag() {
        let command = command_for(
            &terminal("kitty", "/usr/bin/kitty", LAUNCH_BINARY),
            Path::new("/repo"),
        );
        assert_eq!(command.get_program(), "/usr/bin/kitty");
        assert_eq!(args_of(&command), ["--directory", "/repo"]);
    }

    #[test]
    fn gnome_terminal_glues_the_working_directory_flag() {
        let command = command_for(
            &terminal("gnome-terminal", "/usr/bin/gnome-terminal", LAUNCH_BINARY),
            Path::new("/repo"),
        );
        assert_eq!(args_of(&command), ["--working-directory=/repo"]);
    }

    #[test]
    fn windows_terminal_passes_dash_d() {
        let command = command_for(
            &terminal("windows-terminal", "wt", LAUNCH_BINARY),
            Path::new(r"C:\repo"),
        );
        assert_eq!(command.get_program(), "wt");
        assert_eq!(args_of(&command), ["-d", r"C:\repo"]);
    }

    #[test]
    fn warp_binary_receives_the_directory() {
        let command = command_for(
            &terminal("warp", "/usr/local/bin/warp", LAUNCH_BINARY),
            Path::new("/repo"),
        );
        assert_eq!(args_of(&command), ["/repo"]);
    }

    #[test]
    fn cmd_starts_a_visible_prompt_in_the_directory() {
        let command = command_for(
            &terminal("cmd", r"C:\Windows\System32\cmd.exe", LAUNCH_BINARY),
            Path::new(r"C:\Users\foo\my repo"),
        );
        assert_eq!(command.get_program(), "cmd");
        assert_eq!(
            args_of(&command),
            [
                "/C",
                "start",
                "",
                "cmd.exe",
                "/K",
                r#"cd /d "C:\Users\foo\my repo""#
            ]
        );
    }

    #[test]
    fn powershell_stays_open_at_the_directory() {
        let command = command_for(
            &terminal(
                "powershell",
                r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe",
                LAUNCH_BINARY,
            ),
            Path::new(r"C:\repo"),
        );
        assert_eq!(
            args_of(&command),
            [
                "-NoExit",
                "-Command",
                r"Set-Location -LiteralPath 'C:\repo'"
            ]
        );
    }

    #[test]
    fn git_bash_uses_cd_flag() {
        let command = command_for(
            &terminal(
                "git-bash",
                r"C:\Program Files\Git\git-bash.exe",
                LAUNCH_BINARY,
            ),
            Path::new(r"C:\repo"),
        );
        assert_eq!(args_of(&command), [r"--cd=C:\repo"]);
    }
}
