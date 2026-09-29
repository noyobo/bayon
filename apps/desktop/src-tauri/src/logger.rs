// Comprehensive audit logging to daily files
use chrono::Local;
use once_cell::sync::Lazy;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fs::OpenOptions;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Instant;

static LOG_DIR: Lazy<Mutex<Option<PathBuf>>> = Lazy::new(|| Mutex::new(None));
static OFF_FLAG: Lazy<Mutex<Option<PathBuf>>> = Lazy::new(|| Mutex::new(None));
/// Last gate: off-file in the config dir survives restart (UI hydrates later).
static ENABLED: AtomicBool = AtomicBool::new(true);

const REDACTED: &str = "[REDACTED]";
const MAX_STRING_CHARS: usize = 2048;

/// Exact meta keys (case-insensitive) whose values are never written.
const SENSITIVE_KEYS: &[&str] = &[
    "password",
    "token",
    "secret",
    "authorization",
    "api_key",
    "apikey",
    "key",
    "content",
    "patch",
    "body",
    "diff",
    "hunk",
    "output",
];

const TOKEN_PREFIXES: &[&str] = &[
    "ghp_",
    "gho_",
    "ghu_",
    "ghs_",
    "ghr_",
    "github_pat_",
    "glpat-",
    "xoxb-",
    "xoxa-",
    "xoxp-",
    "xoxr-",
    "xoxs-",
];

#[derive(Debug, Serialize, Deserialize)]
pub struct LogEntry {
    pub layer: String, // ui|menu|ipc|git|rust|system
    #[serde(rename = "type")]
    pub log_type: String, // key|click|cmd|stdout|stderr|push|lifecycle|perf
    pub level: String, // debug|info|warn|error
    pub message: String,
    pub meta: Option<serde_json::Value>,
}

pub fn init_logger(config_dir: PathBuf) {
    let log_dir = config_dir.join("logs");
    if let Err(e) = std::fs::create_dir_all(&log_dir) {
        eprintln!("Failed to create logs directory: {}", e);
        return;
    }
    *LOG_DIR.lock().unwrap() = Some(log_dir);

    let off = config_dir.join("audit-log-off");
    ENABLED.store(!off.exists(), Ordering::Relaxed);
    *OFF_FLAG.lock().unwrap() = Some(off);
}

/// Persist on/off next to `logs/` so the next launch honors it before the UI loads.
pub fn set_enabled(on: bool) {
    ENABLED.store(on, Ordering::Relaxed);
    let flag = OFF_FLAG.lock().unwrap();
    let Some(path) = flag.as_ref() else {
        return;
    };
    if on {
        let _ = std::fs::remove_file(path);
    } else {
        let _ = std::fs::write(path, b"");
    }
}

fn today_log_path() -> Option<PathBuf> {
    let dir = LOG_DIR.lock().unwrap();
    let dir = dir.as_ref()?;
    let today = Local::now().format("%Y-%m-%d").to_string();
    Some(dir.join(format!("{}.log", today)))
}

fn format_meta_as_kv(meta: &Option<serde_json::Value>) -> String {
    match meta {
        None => String::new(),
        Some(serde_json::Value::Object(map)) => {
            let pairs: Vec<String> = map.iter().map(|(k, v)| format!("{}={}", k, v)).collect();
            if pairs.is_empty() {
                String::new()
            } else {
                format!(" {}", pairs.join(" "))
            }
        }
        _ => String::new(),
    }
}

fn is_sensitive_key(key: &str) -> bool {
    let lower = key.to_ascii_lowercase();
    SENSITIVE_KEYS.iter().any(|s| *s == lower)
}

fn looks_like_absolute_path(s: &str) -> bool {
    if s.starts_with('/') {
        return true;
    }
    let bytes = s.as_bytes();
    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && (bytes[2] == b'\\' || bytes[2] == b'/')
}

fn repo_basename(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.to_string())
}

fn truncate_str(s: &str) -> String {
    if s.chars().count() <= MAX_STRING_CHARS {
        return s.to_string();
    }
    let truncated: String = s.chars().take(MAX_STRING_CHARS).collect();
    format!("{truncated}…")
}

fn scrub_home_prefix(s: &str) -> String {
    let mut out = s.to_string();
    for var in ["HOME", "USERPROFILE"] {
        if let Ok(home) = std::env::var(var) {
            if home.len() > 1 && out.contains(&home) {
                out = out.replace(&home, "~");
            }
        }
    }
    out
}

fn take_secret_run(rest: &str) -> usize {
    rest.chars()
        .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '=' | '/'))
        .count()
}

/// Scrub tokens, Bearer headers, password=/token= assignments, and URL userinfo.
fn redact_secrets_in_string(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let lower = input.to_ascii_lowercase();
    let mut i = 0;

    while i < input.len() {
        let slice = &input[i..];
        let slice_lower = &lower[i..];

        // URL userinfo only when this slice begins a scheme://user:pass@host
        if let Some((at_idx, userinfo_start)) = find_url_userinfo_at_start(slice) {
            out.push_str(&slice[..userinfo_start]);
            out.push_str("***");
            i += at_idx;
            continue;
        }

        if slice_lower.starts_with("bearer ") {
            out.push_str(&input[i..i + 7]);
            i += 7;
            let n = take_secret_run(&input[i..]);
            out.push_str(REDACTED);
            i += n;
            continue;
        }

        let mut matched = false;
        for prefix in TOKEN_PREFIXES {
            let p = prefix.to_ascii_lowercase();
            if slice_lower.starts_with(&p) {
                out.push_str(&input[i..i + prefix.len()]);
                i += prefix.len();
                let n = take_secret_run(&input[i..]);
                out.push_str(REDACTED);
                i += n;
                matched = true;
                break;
            }
        }
        if matched {
            continue;
        }

        for assign in ["password=", "token="] {
            if slice_lower.starts_with(assign) {
                out.push_str(&input[i..i + assign.len()]);
                i += assign.len();
                let n = input[i..]
                    .chars()
                    .take_while(|c| *c != '&' && !c.is_whitespace())
                    .count();
                out.push_str(REDACTED);
                i += n;
                matched = true;
                break;
            }
        }
        if matched {
            continue;
        }

        let ch = slice.chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }

    truncate_str(&scrub_home_prefix(&out))
}

/// When `s` begins with `scheme://user:pass@`, return (index of `@`, index after `://`).
fn find_url_userinfo_at_start(s: &str) -> Option<(usize, usize)> {
    let scheme_end = s.find("://")?;
    // Scheme must start at index 0
    let scheme = &s[..scheme_end];
    if scheme.is_empty()
        || !scheme
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '.' || c == '-')
    {
        return None;
    }
    let after = scheme_end + 3;
    let rest = &s[after..];
    let at = rest.find('@')?;
    let userinfo = &rest[..at];
    if userinfo.is_empty() || !userinfo.contains(':') {
        return None;
    }
    Some((after + at, after))
}

fn redact_value(value: Value, repo_out: &mut Option<String>) -> Value {
    match value {
        Value::String(s) => Value::String(redact_secrets_in_string(&s)),
        Value::Array(arr) => {
            Value::Array(arr.into_iter().map(|v| redact_value(v, repo_out)).collect())
        }
        Value::Object(map) => Value::Object(redact_object(map, repo_out)),
        other => other,
    }
}

fn redact_object(map: Map<String, Value>, repo_out: &mut Option<String>) -> Map<String, Value> {
    let mut out = Map::new();
    for (key, value) in map {
        if is_sensitive_key(&key) {
            out.insert(key, Value::String(REDACTED.into()));
            continue;
        }
        if key.eq_ignore_ascii_case("path") {
            if let Value::String(ref path) = value {
                if looks_like_absolute_path(path) {
                    if repo_out.is_none() {
                        *repo_out = Some(repo_basename(path));
                    }
                    // Drop absolute path — repo name is injected at the top level.
                    continue;
                }
            }
        }
        out.insert(key, redact_value(value, repo_out));
    }
    out
}

/// Sanitize message + meta before disk write. Returns (message, meta).
pub fn redact_entry(message: String, meta: Option<Value>) -> (String, Option<Value>) {
    let message = redact_secrets_in_string(&message);
    let mut repo: Option<String> = None;
    let meta = meta.map(|m| match m {
        Value::Object(map) => {
            let mut cleaned = redact_object(map, &mut repo);
            if let Some(name) = repo {
                cleaned.insert("repo".into(), json!(name));
            }
            Value::Object(cleaned)
        }
        other => redact_value(other, &mut repo),
    });
    (message, meta)
}

pub fn write_log(entry: LogEntry) -> Result<(), String> {
    if !ENABLED.load(Ordering::Relaxed) {
        return Ok(());
    }
    let path = today_log_path().ok_or("Logger not initialized")?;

    let (message, meta) = redact_entry(entry.message, entry.meta);

    // Format: [timestamp] [layer] [type] [level] message key=value…
    let timestamp = Local::now().format("%Y-%m-%d %H:%M:%S%.3f");
    let kv = format_meta_as_kv(&meta);
    let line = format!(
        "[{}] [{}] [{}] [{}] {}{}",
        timestamp, entry.layer, entry.log_type, entry.level, message, kv
    );

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| format!("Failed to open log file: {}", e))?;

    writeln!(file, "{}", line).map_err(|e| format!("Failed to write log entry: {}", e))?;

    Ok(())
}

/// Timed audit line. `meta` should include millisecond fields (`*_ms` / `total_ms`).
pub fn perf(op: &str, meta: serde_json::Value) {
    let _ = write_log(LogEntry {
        layer: "rust".into(),
        log_type: "perf".into(),
        level: "info".into(),
        message: op.into(),
        meta: Some(meta),
    });
}

/// Convenience writer for engine / command paths (daily file under config/logs).
pub fn error(
    layer: &str,
    log_type: &str,
    message: impl Into<String>,
    meta: Option<serde_json::Value>,
) {
    let _ = write_log(LogEntry {
        layer: layer.into(),
        log_type: log_type.into(),
        level: "error".into(),
        message: message.into(),
        meta,
    });
}

/// Wall-clock span for multi-phase ops. Call [`PerfSpan::mark`] then [`PerfSpan::finish`].
pub struct PerfSpan {
    op: String,
    start: Instant,
    marks: serde_json::Map<String, serde_json::Value>,
}

impl PerfSpan {
    pub fn new(op: impl Into<String>) -> Self {
        Self {
            op: op.into(),
            start: Instant::now(),
            marks: serde_json::Map::new(),
        }
    }

    pub fn start(&self) -> Instant {
        self.start
    }

    pub fn mark(&mut self, name: &str) {
        self.marks.insert(
            format!("{name}_ms"),
            json!(self.start.elapsed().as_millis()),
        );
    }

    pub fn finish(mut self, extra: serde_json::Value) {
        self.marks
            .insert("total_ms".into(), json!(self.start.elapsed().as_millis()));
        if let serde_json::Value::Object(map) = extra {
            for (k, v) in map {
                self.marks.insert(k, v);
            }
        }
        perf(&self.op, serde_json::Value::Object(self.marks));
    }
}

/// Remove daily `*.log` files. Leaves the folder and anything that is not a log.
pub fn clear_logs() -> Result<usize, String> {
    let dir = LOG_DIR
        .lock()
        .unwrap()
        .as_ref()
        .cloned()
        .ok_or("Logger not initialized")?;
    let entries = std::fs::read_dir(&dir).map_err(|e| format!("Failed to read logs: {e}"))?;
    let mut removed = 0;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to read logs: {e}"))?;
        let path = entry.path();
        let is_log = path.extension().and_then(|ext| ext.to_str()) == Some("log");
        if is_log && path.is_file() {
            std::fs::remove_file(&path).map_err(|e| format!("Failed to remove log: {e}"))?;
            removed += 1;
        }
    }
    Ok(removed)
}

pub fn open_logs_folder() -> Result<(), String> {
    let dir = LOG_DIR.lock().unwrap();
    let dir = dir.as_ref().ok_or("Logger not initialized")?;

    #[cfg(target_os = "macos")]
    {
        crate::proc::hidden("open")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("Failed to open logs folder: {}", e))?;
    }

    #[cfg(target_os = "windows")]
    {
        crate::proc::hidden("explorer")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("Failed to open logs folder: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        crate::proc::hidden("xdg-open")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("Failed to open logs folder: {}", e))?;
    }

    Ok(())
}

pub fn open_today_log() -> Result<(), String> {
    let path = today_log_path().ok_or("Logger not initialized")?;

    if !path.exists() {
        return Err("No log file for today yet".to_string());
    }

    #[cfg(target_os = "macos")]
    {
        crate::proc::hidden("open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open log file: {}", e))?;
    }

    #[cfg(target_os = "windows")]
    {
        crate::proc::hidden("notepad")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open log file: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        crate::proc::hidden("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to open log file: {}", e))?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn redacts_sensitive_keys_exactly() {
        let (_, meta) = redact_entry(
            "ok".into(),
            Some(json!({
                "password": "secret123",
                "token": "ghp_aaaa",
                "content": "fn main() {}",
                "author": "Ada",
                "apiKey": "xyz",
            })),
        );
        let m = meta.unwrap();
        assert_eq!(m["password"], REDACTED);
        assert_eq!(m["token"], REDACTED);
        assert_eq!(m["content"], REDACTED);
        assert_eq!(m["apiKey"], REDACTED);
        assert_eq!(m["author"], "Ada");
    }

    #[test]
    fn path_becomes_repo_basename() {
        let (_, meta) = redact_entry(
            "history_commit invalid oid".into(),
            Some(json!({
                "path": "/Users/demo/projects/angkorgit",
                "oid": "deadbeef",
            })),
        );
        let m = meta.unwrap();
        assert_eq!(m["repo"], "angkorgit");
        assert!(m.get("path").is_none());
        assert_eq!(m["oid"], "deadbeef");
    }

    #[test]
    fn nested_args_path_and_content() {
        let (_, meta) = redact_entry(
            "command=write_file".into(),
            Some(json!({
                "args": {
                    "path": "/home/u/my-repo",
                    "file": "src/a.ts",
                    "content": "export const x = 1;",
                    "password": "nope",
                },
                "duration": 12,
                "status": "ok",
            })),
        );
        let m = meta.unwrap();
        assert_eq!(m["repo"], "my-repo");
        assert_eq!(m["args"]["file"], "src/a.ts");
        assert_eq!(m["args"]["content"], REDACTED);
        assert_eq!(m["args"]["password"], REDACTED);
        assert!(m["args"].get("path").is_none());
    }

    #[test]
    fn redacts_bearer_and_token_prefixes_in_message() {
        let (msg, _) = redact_entry(
            "auth Bearer ghp_ABCDEFG123 and glpat-xyz99 done".into(),
            None,
        );
        assert!(msg.contains("Bearer [REDACTED]"), "{msg}");
        assert!(
            msg.contains("ghp_[REDACTED]") || msg.contains("Bearer"),
            "{msg}"
        );
        assert!(!msg.contains("ABCDEFG123"), "{msg}");
        assert!(!msg.contains("xyz99"), "{msg}");
    }

    #[test]
    fn redacts_url_userinfo() {
        let (msg, _) = redact_entry(
            "clone https://user:secret123@github.com/org/repo.git".into(),
            None,
        );
        assert!(msg.contains("https://***@github.com/org/repo.git"), "{msg}");
        assert!(!msg.contains("secret123"), "{msg}");
    }

    #[test]
    fn author_not_redacted_by_auth_substring() {
        let (_, meta) = redact_entry(
            "ok".into(),
            Some(json!({ "author": "Pat", "authorized": true })),
        );
        let m = meta.unwrap();
        assert_eq!(m["author"], "Pat");
        assert_eq!(m["authorized"], true);
    }

    #[test]
    fn truncates_long_strings() {
        let long = "x".repeat(MAX_STRING_CHARS + 50);
        let (msg, _) = redact_entry(long, None);
        assert!(msg.ends_with('…'));
        assert!(msg.chars().count() <= MAX_STRING_CHARS + 1);
    }

    #[test]
    fn write_log_skips_when_disabled_and_persists() {
        let dir =
            std::env::temp_dir().join(format!("bayon-audit-{}-{}", std::process::id(), "off"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        init_logger(dir.clone());

        set_enabled(false);
        write_log(LogEntry {
            layer: "rust".into(),
            log_type: "lifecycle".into(),
            level: "info".into(),
            message: "should-not-land".into(),
            meta: None,
        })
        .unwrap();
        let today = Local::now().format("%Y-%m-%d").to_string();
        let log = dir.join("logs").join(format!("{today}.log"));
        assert!(!log.exists());
        assert!(dir.join("audit-log-off").exists());

        init_logger(dir.clone());
        write_log(LogEntry {
            layer: "rust".into(),
            log_type: "lifecycle".into(),
            level: "info".into(),
            message: "still-off".into(),
            meta: None,
        })
        .unwrap();
        assert!(!log.exists());

        set_enabled(true);
        write_log(LogEntry {
            layer: "rust".into(),
            log_type: "lifecycle".into(),
            level: "info".into(),
            message: "back-on".into(),
            meta: None,
        })
        .unwrap();
        let body = std::fs::read_to_string(&log).unwrap();
        assert!(body.contains("back-on"), "{body}");
        assert!(!body.contains("should-not-land"));
        assert!(!dir.join("audit-log-off").exists());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn clear_logs_removes_daily_files_only() {
        let dir = std::env::temp_dir().join(format!("bayon-audit-{}-clear", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        init_logger(dir.clone());
        let logs = dir.join("logs");
        std::fs::write(logs.join("2026-01-01.log"), "old").unwrap();
        std::fs::write(logs.join("notes.txt"), "keep").unwrap();

        assert_eq!(clear_logs().unwrap(), 1);
        assert!(!logs.join("2026-01-01.log").exists());
        assert_eq!(
            std::fs::read_to_string(logs.join("notes.txt")).unwrap(),
            "keep"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }
}
