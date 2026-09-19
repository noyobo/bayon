use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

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
        // Interactive non-login (VS Code / Cursor). `-l` re-runs profile on every tab.
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORFGBG", color_fg_bg);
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
}
