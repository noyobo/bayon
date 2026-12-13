//! Local HTML file preview.
//!
//! Renders an HTML file from a repository's working tree inside an in-app
//! iframe. The document and its relative assets (`<img>`, `<link>`, `<script>`,
//! CSS `url(...)`) are served through a custom `bayon-html` protocol so a page
//! loads exactly as it would from disk, rather than as a `data:` blob that can
//! never resolve its siblings. Device emulation (user agent, safe-area insets)
//! is passed on the document URL's query string and injected before page
//! scripts run.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use tauri::http::{header, Response, StatusCode};

use crate::error::{AppError, AppResult};

/// The one file the protocol currently serves. A single slot keeps the handler
/// stateless per open: the webview is closed before another file is opened, so
/// there is never more than one live preview.
struct HtmlPreviewTarget {
    /// Absolute repository path, used as the root for relative asset lookups.
    repo_path: String,
    /// File path relative to the repository root (the document being previewed).
    file: String,
    /// Commit the document and its assets are read from. `None` reads the
    /// working tree; `Some` covers a file that was deleted there, whose last
    /// version only exists in the tree.
    rev: Option<String>,
}

static TARGET: OnceLock<Mutex<HtmlPreviewTarget>> = OnceLock::new();

fn target_lock() -> &'static Mutex<HtmlPreviewTarget> {
    TARGET.get_or_init(|| {
        Mutex::new(HtmlPreviewTarget {
            repo_path: String::new(),
            file: String::new(),
            rev: None,
        })
    })
}

/// Cap on a served file, matching the diff `MAX_EXPAND_BYTES`. A larger asset is
/// refused rather than streamed, so a stray huge file cannot stall the webview.
const MAX_SERVE_BYTES: u64 = 1024 * 1024;

/// Resolve a URL path (the part after `bayon-html://localhost/`) against the
/// previewed file's directory, refusing to escape the repository root.
///
/// The document itself is addressed as `/` (no path); any other path is a
/// sibling or descendant asset. `..` and absolute segments are rejected so a
/// crafted URL cannot read arbitrary files outside the repository.
fn resolve_asset(root: &Path, document_dir: &Path, request_path: &str) -> Option<PathBuf> {
    let decoded = percent_decode(request_path);
    let rel = decoded.trim_start_matches('/');
    if rel.is_empty() {
        return None;
    }
    let mut candidate = document_dir.to_path_buf();
    for part in rel.split('/') {
        match part {
            "" | "." => continue,
            ".." => return None,
            segment => candidate.push(segment),
        }
    }
    if !candidate.starts_with(root) {
        return None;
    }
    Some(candidate)
}

/// Minimal percent-decode for the path component (the document name may carry
/// spaces or non-ASCII characters encoded by the URL parser).
fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn content_type_for(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_lowercase)
    {
        Some(ext) => match ext.as_str() {
            "html" | "htm" => "text/html",
            "css" => "text/css",
            "js" | "mjs" => "text/javascript",
            "json" => "application/json",
            "svg" => "image/svg+xml",
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "gif" => "image/gif",
            "webp" => "image/webp",
            "ico" => "image/x-icon",
            "woff" => "font/woff",
            "woff2" => "font/woff2",
            "ttf" => "font/ttf",
            "otf" => "font/otf",
            "txt" => "text/plain",
            _ => "application/octet-stream",
        },
        None => "application/octet-stream",
    }
}

/// Outcome of a byte read: the protocol maps each case onto a status code.
enum Source {
    Bytes(Vec<u8>),
    Missing,
    TooLarge,
}

/// Document or asset bytes. A pinned revision reads the commit tree, so a file
/// deleted from the working tree still renders with its siblings; otherwise the
/// working tree is the source.
fn read_source(repo_path: &str, rel: &Path, rev: Option<&str>) -> Source {
    if let Some(rev) = rev {
        let Ok(oid) = git2::Oid::from_str(rev) else {
            return Source::Missing;
        };
        let Ok(repo) = super::repo::open(repo_path) else {
            return Source::Missing;
        };
        let Ok(commit) = repo.find_commit(oid) else {
            return Source::Missing;
        };
        let Ok(tree) = commit.tree() else {
            return Source::Missing;
        };
        let Ok(entry) = tree.get_path(rel) else {
            return Source::Missing;
        };
        let Ok(blob) = repo.find_blob(entry.id()) else {
            return Source::Missing;
        };
        if blob.size() > MAX_SERVE_BYTES as usize {
            return Source::TooLarge;
        }
        return Source::Bytes(blob.content().to_vec());
    }
    let full = PathBuf::from(repo_path).join(rel);
    let Ok(meta) = std::fs::metadata(&full) else {
        return Source::Missing;
    };
    if meta.len() > MAX_SERVE_BYTES {
        return Source::TooLarge;
    }
    match std::fs::read(&full) {
        Ok(bytes) => Source::Bytes(bytes),
        Err(_) => Source::Missing,
    }
}

/// Serve one request. The document (`/`) reads the previewed file; anything else
/// resolves as a sibling asset under the repository. Both are capped and read
/// from the recorded revision, or from the working tree when none is pinned.
pub fn serve(request: tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    let not_found = || {
        Response::builder()
            .status(StatusCode::NOT_FOUND)
            .body(Vec::new())
            .unwrap()
    };
    let bad_request = || {
        Response::builder()
            .status(StatusCode::BAD_REQUEST)
            .body(Vec::new())
            .unwrap()
    };

    let (repo_path, document_rel, rev) = {
        let Ok(target) = target_lock().lock() else {
            return bad_request();
        };
        (
            target.repo_path.clone(),
            target.file.clone(),
            target.rev.clone(),
        )
    };
    if repo_path.is_empty() {
        return bad_request();
    }

    let root = PathBuf::from(&repo_path);
    let request_path = request.uri().path().to_string();
    let is_document = request_path.is_empty() || request_path == "/";

    // The document itself is addressed as `/` and must map to the previewed
    // file, not its directory. Everything else resolves as a sibling asset.
    let rel = if is_document {
        PathBuf::from(&document_rel)
    } else {
        let document_dir = root
            .join(&document_rel)
            .parent()
            .unwrap_or(&root)
            .to_path_buf();
        let Some(asset) = resolve_asset(&root, &document_dir, &request_path) else {
            return not_found();
        };
        match asset.strip_prefix(&root) {
            Ok(rel) => rel.to_path_buf(),
            Err(_) => return not_found(),
        }
    };

    let bytes = match read_source(&repo_path, &rel, rev.as_deref()) {
        Source::Bytes(bytes) => bytes,
        Source::TooLarge => return bad_request(),
        Source::Missing => return not_found(),
    };
    let content_type = if is_document {
        "text/html"
    } else {
        content_type_for(&rel)
    };

    // The document may carry device-emulation params in its query string. Inject
    // a user-agent override and safe-area CSS vars before the page's own scripts
    // run, so mobile layouts and `env(safe-area-inset-*)` behave as on device.
    if is_document {
        if let Some(injected) = inject_device_emulation(&request, &bytes) {
            return Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
                .body(injected)
                .unwrap();
        }
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(
            header::CONTENT_TYPE,
            format!("{content_type}; charset=utf-8"),
        )
        .body(bytes)
        .unwrap()
}

/// Device-emulation query params on the document request. The frontend appends
/// these when a mobile preset is selected; absent params mean "render as-is".
struct DeviceQuery {
    safe_top: f64,
    safe_right: f64,
    safe_bottom: f64,
    safe_left: f64,
    user_agent: Option<String>,
}

/// Percent-decode a query value (spaces, non-ASCII in the UA string).
fn percent_decode_query(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Parse the raw query string into key/value pairs (no full URL parser needed).
fn parse_query(query: &str) -> Vec<(String, String)> {
    query
        .split('&')
        .filter(|s| !s.is_empty())
        .filter_map(|pair| {
            let (k, v) = pair.split_once('=')?;
            Some((percent_decode_query(k), percent_decode_query(v)))
        })
        .collect()
}

fn query_get(pairs: &[(String, String)], key: &str) -> Option<String> {
    pairs.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone())
}

/// Inject the emulation script when device params are present. Returns `None`
/// when the request carries no emulation (render untouched).
fn inject_device_emulation(
    request: &tauri::http::Request<Vec<u8>>,
    html: &[u8],
) -> Option<Vec<u8>> {
    let query = request.uri().query()?;
    if query.is_empty() {
        return None;
    }
    let pairs = parse_query(query);
    let device = DeviceQuery {
        safe_top: query_get(&pairs, "safe_top")
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.0),
        safe_right: query_get(&pairs, "safe_right")
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.0),
        safe_bottom: query_get(&pairs, "safe_bottom")
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.0),
        safe_left: query_get(&pairs, "safe_left")
            .and_then(|v| v.parse().ok())
            .unwrap_or(0.0),
        user_agent: query_get(&pairs, "ua"),
    };
    let has_params = pairs.iter().any(|(k, _)| {
        k == "safe_top" || k == "safe_right" || k == "safe_bottom" || k == "safe_left" || k == "ua"
    });
    if !has_params {
        return None;
    }

    let safe_script = format!(
        r#"<script>
(function () {{
  const __safe = {{
    top: "{top:.1}px",
    right: "{right:.1}px",
    bottom: "{bottom:.1}px",
    left: "{left:.1}px",
  }};
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :root {{
      --safe-area-inset-top: ${{__safe.top}};
      --safe-area-inset-right: ${{__safe.right}};
      --safe-area-inset-bottom: ${{__safe.bottom}};
      --safe-area-inset-left: ${{__safe.left}};
    }}
  `);
  document.adoptedStyleSheets = [sheet, ...document.adoptedStyleSheets];
  const orig = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (prop, value, priority) {{
    if (prop.startsWith("--safe-area-inset-")) {{
      const tail = prop.slice("--safe-area-inset-".length);
      const known = {{
        top: __safe.top, right: __safe.right, bottom: __safe.bottom, left: __safe.left,
      }};
      if (tail in known) value = known[tail];
    }}
    return orig.call(this, prop, value, priority);
  }};
}})();
</script>"#,
        top = device.safe_top,
        right = device.safe_right,
        bottom = device.safe_bottom,
        left = device.safe_left,
    );

    let ua_script = device.user_agent.map(|ua| {
        // Escape `</script>` and backslashes so the UA string cannot break out.
        let ua_escaped = ua.replace('\\', "\\\\").replace("</", "<\\/");
        format!(
            r#"<script>
Object.defineProperty(navigator, "userAgent", {{ get: () => "{ua}" }});
Object.defineProperty(navigator, "platform", {{ get: () => "iPhone" }});
</script>"#,
            ua = ua_escaped
        )
    });

    let mut injection = safe_script;
    if let Some(ua) = ua_script {
        injection.push_str(&ua);
    }

    // Insert right after <head ...> (or <html> / start) so it runs before page
    // scripts. Match the first opening tag that starts a document.
    let text = String::from_utf8_lossy(html).into_owned();
    let injected = inject_after_head(&text, &injection);
    Some(injected.into_bytes())
}

/// Insert `injection` immediately after the first `<head...>` tag when present,
/// otherwise at the very start of the document.
fn inject_after_head(html: &str, injection: &str) -> String {
    let lower = html.to_ascii_lowercase();
    if let Some(pos) = lower.find("<head") {
        if let Some(close) = html[pos..].find('>') {
            let end = pos + close + 1;
            let mut out = String::with_capacity(html.len() + injection.len());
            out.push_str(&html[..end]);
            out.push_str(injection);
            out.push_str(&html[end..]);
            return out;
        }
    }
    let mut out = String::with_capacity(html.len() + injection.len());
    out.push_str(injection);
    out.push_str(html);
    out
}

/// Record the file the `bayon-html` protocol should serve. The frontend calls
/// this before mounting the in-app iframe, so the protocol handler can resolve
/// the document and its relative assets against the recorded target.
///
/// `rev` pins the commit a deleted document is read from. It relaxes the
/// on-disk file check — the file is gone — but keeps the same containment rule:
/// the path is relative, carries no `..`, and stays inside the repository.
pub fn set_target(path: String, file: String, rev: Option<String>) -> AppResult<()> {
    let root = PathBuf::from(&path)
        .canonicalize()
        .map_err(|_| AppError::other("repository path not found"))?;

    let rel = match rev {
        Some(_) => {
            let candidate = Path::new(&file);
            if file.is_empty()
                || candidate.is_absolute()
                || file.split(['/', '\\']).any(|part| part == "..")
            {
                return Err(AppError::other("HTML file must live inside the repository"));
            }
            file
        }
        None => {
            // Validate the file lives under the repo so the protocol can never be
            // pointed at an arbitrary path.
            let document = root
                .join(&file)
                .canonicalize()
                .map_err(|_| AppError::other("HTML file not found"))?;
            if !document.starts_with(&root) || !document.is_file() {
                return Err(AppError::other("HTML file must live inside the repository"));
            }
            document
                .strip_prefix(&root)
                .map_err(|_| AppError::other("HTML file must live inside the repository"))?
                .to_string_lossy()
                .into_owned()
        }
    };

    let Ok(mut target) = target_lock().lock() else {
        return Err(AppError::other("HTML preview is busy"));
    };
    *target = HtmlPreviewTarget {
        repo_path: path,
        file: rel,
        rev,
    };
    Ok(())
}

/// Clear the recorded target, releasing the slot when the preview closes.
pub fn clear_target() -> AppResult<()> {
    if let Ok(mut target) = target_lock().lock() {
        target.repo_path.clear();
        target.file.clear();
        target.rev = None;
    }
    Ok(())
}
