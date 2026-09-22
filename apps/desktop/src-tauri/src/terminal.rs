use std::collections::HashMap;
use std::io::{Read, Write};
#[cfg(not(target_os = "windows"))]
use std::process::{Command as ProcessCommand, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
#[cfg(not(target_os = "windows"))]
use std::time::{Duration, Instant};

use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use serde_json::json;
use tauri::{AppHandle, Emitter};

use crate::error::{AppError, AppResult};
use crate::logger::{self, PerfSpan};

struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
}

#[derive(Default)]
pub struct TerminalSessions {
    sessions: Mutex<HashMap<u32, PtySession>>,
    next_id: AtomicU32,
}

#[derive(Default)]
pub struct TerminalState(Arc<TerminalSessions>);

impl TerminalState {
    pub fn sessions(&self) -> Arc<TerminalSessions> {
        Arc::clone(&self.0)
    }
}

#[derive(Serialize, Clone)]
struct TermData {
    data: String,
}

/// PTY reads split mid-codepoint. `from_utf8_lossy` on each chunk turns one
/// CJK char into three U+FFFD. Hold an incomplete tail until the next read.
fn decode_pty_chunk(carry: &mut Vec<u8>, chunk: &[u8]) -> String {
    carry.extend_from_slice(chunk);
    let mut out = String::new();
    loop {
        match std::str::from_utf8(carry) {
            Ok(s) => {
                out.push_str(s);
                carry.clear();
                break;
            }
            Err(e) => {
                let valid = e.valid_up_to();
                out.push_str(std::str::from_utf8(&carry[..valid]).expect("valid utf-8 prefix"));
                match e.error_len() {
                    None => {
                        carry.drain(..valid);
                        break;
                    }
                    Some(len) => {
                        out.push('\u{FFFD}');
                        carry.drain(..valid + len);
                    }
                }
            }
        }
    }
    out
}

fn shell_path() -> String {
    #[cfg(target_os = "windows")]
    {
        "powershell.exe".into()
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string())
    }
}

const SHELL_ENV_SKIP: &[&str] = &["_", "SHLVL", "PWD", "OLDPWD", "COLUMNS", "LINES", "TERM"];

/// `$SHELL -ilc` once, same idea as VS Code's shell-env resolver: a Dock-launched
/// app never sees `.zprofile`, and `-l` on every tab re-runs the profile.
/// ponytail: cached for the process, 5s cap. A profile that waits on stdin is
/// killed and the tab keeps the GUI env. Upgrade: refresh from a command.
fn user_shell_env() -> &'static HashMap<String, String> {
    static ENV: OnceLock<HashMap<String, String>> = OnceLock::new();
    ENV.get_or_init(|| {
        #[cfg(target_os = "windows")]
        {
            HashMap::new()
        }
        #[cfg(not(target_os = "windows"))]
        capture_user_shell_env().unwrap_or_default()
    })
}

#[cfg(not(target_os = "windows"))]
fn is_fish(shell: &str) -> bool {
    std::path::Path::new(shell)
        .file_name()
        .and_then(|n| n.to_str())
        == Some("fish")
}

fn is_utf8_lang(lang: &str) -> bool {
    let lower = lang.to_ascii_lowercase();
    lower.ends_with(".utf-8") || lower.ends_with(".utf8")
}

/// `None` when `lang` is already UTF-8 and should be left alone.
/// xterm only decodes UTF-8; zsh turns MULTIBYTE off if startup locale is not.
fn normalize_lang(lang: Option<&str>) -> Option<String> {
    let Some(lang) = lang.map(str::trim).filter(|s| !s.is_empty()) else {
        return Some("en_US.UTF-8".into());
    };
    if is_utf8_lang(lang) {
        return None;
    }
    let base = lang.split(['.', '@']).next().unwrap_or(lang);
    if base.is_empty() || base.eq_ignore_ascii_case("C") || base.eq_ignore_ascii_case("POSIX") {
        Some("en_US.UTF-8".into())
    } else {
        Some(format!("{base}.UTF-8"))
    }
}

fn parse_marked_env(text: &str, mark: &str) -> HashMap<String, String> {
    let Some(start) = text.find(mark) else {
        return HashMap::new();
    };
    let rest = &text[start + mark.len()..];
    let end = rest.rfind(mark).unwrap_or(rest.len());
    let mut map = HashMap::new();
    for line in rest[..end].split('\n') {
        let Some((key, value)) = line.trim_end_matches('\r').split_once('=') else {
            continue;
        };
        if key.is_empty() || SHELL_ENV_SKIP.contains(&key) {
            continue;
        }
        map.insert(key.to_string(), value.to_string());
    }
    map
}

#[cfg(not(target_os = "windows"))]
fn capture_user_shell_env() -> Option<HashMap<String, String>> {
    let shell = shell_path();
    let mark = format!("__BAYON_ENV_{:x}__", std::process::id());
    let script = if is_fish(&shell) {
        format!("echo -n '{mark}'; env; echo -n '{mark}'; exit")
    } else {
        format!("echo -n '{mark}'; command env; echo -n '{mark}'; exit")
    };
    let mut command = ProcessCommand::new(&shell);
    if is_fish(&shell) {
        command.args(["-l", "-c", &script]);
    } else {
        command.args(["-ilc", &script]);
    }
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    let started = Instant::now();
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(err) => {
            logger::error(
                "rust",
                "term",
                "shell env dump failed to spawn",
                Some(json!({ "error": err.to_string() })),
            );
            return None;
        }
    };
    let Some(mut stdout) = child.stdout.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return None;
    };
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stdout.read_to_end(&mut buf);
        let _ = tx.send(buf);
    });
    let bytes = loop {
        match rx.recv_timeout(Duration::from_millis(50)) {
            Ok(buf) => break buf,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout)
                if started.elapsed() > Duration::from_secs(5) =>
            {
                let _ = child.kill();
                let _ = child.wait();
                logger::error("rust", "term", "shell env dump timed out", None);
                return None;
            }
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    };
    let _ = child.wait();
    let env = parse_marked_env(&String::from_utf8_lossy(&bytes), &mark);
    if env.is_empty() {
        logger::error("rust", "term", "shell env dump was empty", None);
        return None;
    }
    Some(env)
}

#[cfg(not(target_os = "windows"))]
fn apply_user_env(cmd: &mut CommandBuilder) {
    let env = user_shell_env();
    for (key, value) in env {
        cmd.env(key, value);
    }
    // LC_ALL beats LANG. Drop a non-UTF-8 lock so the shell starts multibyte.
    if !env.get("LC_ALL").is_some_and(|v| is_utf8_lang(v)) {
        cmd.env_remove("LC_ALL");
        let source = env.get("LC_ALL").or(env.get("LANG")).map(String::as_str);
        if let Some(lang) = normalize_lang(source) {
            cmd.env("LANG", lang);
        }
    }
}

fn default_shell(dark: bool) -> CommandBuilder {
    let color_fg_bg = if dark { "15;0" } else { "0;15" };
    #[cfg(target_os = "windows")]
    {
        let mut cmd = CommandBuilder::new("powershell.exe");
        cmd.env("COLORFGBG", color_fg_bg);
        cmd
    }
    #[cfg(not(target_os = "windows"))]
    {
        let shell = shell_path();
        let mut cmd = CommandBuilder::new(&shell);
        apply_user_env(&mut cmd);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORFGBG", color_fg_bg);
        cmd.env("COLORTERM", "truecolor");
        cmd
    }
}

pub fn create(
    app: &AppHandle,
    state: &Arc<TerminalSessions>,
    cwd: &str,
    cols: u16,
    rows: u16,
    dark: bool,
) -> AppResult<u32> {
    let mut span = PerfSpan::new("term.create");
    let started = span.start();
    let shell = shell_path();

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| AppError::other(format!("failed to open pty: {e}")))?;
    span.mark("openpty");

    let mut cmd = default_shell(dark);
    cmd.cwd(cwd);
    let mut child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| AppError::other(format!("failed to spawn shell: {e}")))?;
    span.mark("spawn");
    let killer = child.clone_killer();

    let id = state.next_id.fetch_add(1, Ordering::SeqCst) + 1;

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| AppError::other(format!("failed to clone pty reader: {e}")))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| AppError::other(format!("failed to take pty writer: {e}")))?;
    span.mark("io");

    state.sessions.lock().unwrap().insert(
        id,
        PtySession {
            writer,
            master: pair.master,
            killer,
        },
    );
    span.mark("insert");

    span.finish(json!({
        "id": id,
        "shell": shell,
        "cols": cols,
        "rows": rows,
        "dark": dark,
        "cwd_len": cwd.len(),
        "env_keys": user_shell_env().len(),
    }));

    let app_handle = app.clone();
    let first_bytes = AtomicBool::new(false);
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut carry = Vec::new();
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => {
                    if !carry.is_empty() {
                        let data = String::from_utf8_lossy(&carry).into_owned();
                        let _ = app_handle.emit(&format!("term-data-{id}"), TermData { data });
                    }
                    break;
                }
                Ok(n) => {
                    if !first_bytes.swap(true, Ordering::Relaxed) {
                        logger::perf(
                            "term.first_bytes",
                            json!({
                                "id": id,
                                "ms": started.elapsed().as_millis(),
                                "bytes": n,
                            }),
                        );
                    }
                    let data = decode_pty_chunk(&mut carry, &buf[..n]);
                    if data.is_empty() {
                        continue;
                    }
                    let _ = app_handle.emit(&format!("term-data-{id}"), TermData { data });
                }
            }
        }
    });

    let exit_app = app.clone();
    let exit_sessions = Arc::clone(state);
    std::thread::spawn(move || {
        let _ = child.wait();
        exit_sessions.sessions.lock().unwrap().remove(&id);
        let _ = exit_app.emit(&format!("term-exit-{id}"), ());
    });

    Ok(id)
}

pub fn write(state: &TerminalSessions, id: u32, data: &str) -> AppResult<()> {
    let mut sessions = state.sessions.lock().unwrap();
    let session = sessions
        .get_mut(&id)
        .ok_or_else(|| AppError::other("terminal session not found"))?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(AppError::from)?;
    session.writer.flush().ok();
    Ok(())
}

pub fn resize(state: &TerminalSessions, id: u32, cols: u16, rows: u16) -> AppResult<()> {
    let sessions = state.sessions.lock().unwrap();
    let session = sessions
        .get(&id)
        .ok_or_else(|| AppError::other("terminal session not found"))?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| AppError::other(format!("resize failed: {e}")))?;
    Ok(())
}

pub fn kill(state: &TerminalSessions, id: u32) -> AppResult<()> {
    if let Some(mut session) = state.sessions.lock().unwrap().remove(&id) {
        session.killer.kill().ok();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::decode_pty_chunk;

    #[test]
    fn rejoins_a_cjk_char_split_across_pty_reads() {
        // 题 = E9 A2 98. Lossy-per-chunk made this three U+FFFD after a complete 问.
        let mut carry = Vec::new();
        assert_eq!(decode_pty_chunk(&mut carry, &[0xE9]), "");
        assert_eq!(carry, vec![0xE9]);
        assert_eq!(decode_pty_chunk(&mut carry, &[0xA2, 0x98]), "题");
        assert!(carry.is_empty());
    }

    #[test]
    fn still_replaces_a_real_invalid_byte() {
        let mut carry = Vec::new();
        assert_eq!(decode_pty_chunk(&mut carry, b"a\xffb"), "a\u{FFFD}b");
        assert!(carry.is_empty());
    }

    #[test]
    fn marked_env_ignores_profile_noise_and_keeps_equals_in_values() {
        let raw = "welcome to zsh\nMARK\nPATH=/opt/homebrew/bin:/usr/bin\nLANG=zh_CN.UTF-8\nFOO=bar=baz\nTERM=dumb\n_=/usr/bin/env\nMARK\n";
        let env = super::parse_marked_env(raw, "MARK");
        assert_eq!(
            env.get("PATH").map(String::as_str),
            Some("/opt/homebrew/bin:/usr/bin")
        );
        assert_eq!(env.get("LANG").map(String::as_str), Some("zh_CN.UTF-8"));
        assert_eq!(env.get("FOO").map(String::as_str), Some("bar=baz"));
        assert!(env.get("TERM").is_none());
        assert!(env.get("welcome").is_none());
    }

    #[test]
    fn lang_stays_when_already_utf8_and_gains_a_suffix_otherwise() {
        assert_eq!(super::normalize_lang(Some("zh_CN.UTF-8")), None);
        assert_eq!(
            super::normalize_lang(Some("zh_CN")),
            Some("zh_CN.UTF-8".into())
        );
        assert_eq!(super::normalize_lang(Some("C")), Some("en_US.UTF-8".into()));
        assert_eq!(super::normalize_lang(None), Some("en_US.UTF-8".into()));
    }
}
